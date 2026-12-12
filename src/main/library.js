// Quiz-Bibliothek: jedes Quiz ist ein Ordner <bibliothek>/<quiz-id>/ mit quiz.json und media/.
import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizeQuiz, collectMedia } from '../shared/model.js';
import { mediaFileName, isSafeMediaPath, sanitizeImportedQuiz } from '../shared/transfer.js';
import { uniqueSuffix, writeFileAtomic } from './atomic.js';

/** Vorlagen, die es schon vor .vorlagen.json gab (wurden bei bestehenden Bibliotheken installiert). */
const LEGACY_TEMPLATES = ['beispielquiz'];

/** Wurde ein installiertes Vorlagen-Quiz seit der Installation nicht verändert? */
function isUnedited(quiz, entry, markerTime) {
  if (entry.stamp) return quiz.updatedAt === entry.stamp;
  // Ältere .vorlagen.json ohne Zeitstempel: Die Datei wurde direkt nach der Installation geschrieben.
  const t = Date.parse(quiz.updatedAt);
  return quiz.updatedAt === quiz.createdAt || (markerTime != null && Math.abs(t - markerTime) < 2 * 60 * 1000);
}

export class Library {
  constructor(root) {
    this.root = root;
  }

  /**
   * Mitgelieferte Vorlagen installieren bzw. aktualisieren. In .vorlagen.json steht pro Vorlage
   * { version, id, stamp } (stamp = updatedAt direkt nach der Installation). Damit gilt:
   *  - neue Vorlage            → wird installiert
   *  - gelöschte Vorlage       → kommt nicht wieder
   *  - neue Version (templateVersion in quiz.json) und Quiz unverändert → wird ersetzt
   *  - neue Version, Quiz aber selbst bearbeitet → bleibt; die neue Version kommt zusätzlich dazu
   */
  async init(templateDirs = []) {
    await fs.mkdir(this.root, { recursive: true });
    const marker = path.join(this.root, '.vorlagen.json');
    const raw = await fs.readFile(marker, 'utf8').then(JSON.parse).catch(() => null);
    const markerTime = (await fs.stat(marker).catch(() => null))?.mtimeMs ?? null;
    let state = {};
    if (Array.isArray(raw)) for (const name of raw) state[name] = { version: 1, id: null, stamp: null };
    else if (raw && typeof raw === 'object') state = raw;
    else if ((await this.list()).length) for (const name of LEGACY_TEMPLATES) state[name] = { version: 1, id: null, stamp: null };

    for (const dir of templateDirs) {
      const name = path.basename(dir);
      const tpl = JSON.parse(await fs.readFile(path.join(dir, 'quiz.json'), 'utf8'));
      const version = Number(tpl.templateVersion) || 1;
      const entry = state[name];
      if (entry && version <= entry.version) continue;
      if (entry) {
        const oldId = entry.id || tpl.id;
        const existing = await this.load(oldId).catch(() => null);
        if (!existing) {
          state[name] = { ...entry, version }; // gelöscht – bleibt gelöscht
          continue;
        }
        if (isUnedited(existing, entry, markerTime)) await this.remove(oldId);
      }
      const id = await this.installFromFolder(dir);
      state[name] = { version, id, stamp: (await this.load(id)).updatedAt };
    }
    await writeFileAtomic(marker, JSON.stringify(state, null, 2));
  }

  quizDir(id) {
    if (!/^[\w-]+$/.test(id)) throw new Error(`Ungültige Quiz-ID: ${id}`);
    return path.join(this.root, id);
  }

  async list() {
    const entries = await fs.readdir(this.root, { withFileTypes: true }).catch(() => []);
    const quizzes = [];
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith('.')) continue;
      try {
        const quiz = await this.load(e.name);
        const questionCount = quiz.categories.reduce((n, c) => n + c.questions.length, 0);
        const kidsCount = quiz.categories.reduce((n, c) => n + c.kidsQuestions.length, 0);
        quizzes.push({
          id: quiz.id,
          title: quiz.title,
          updatedAt: quiz.updatedAt,
          categoryCount: quiz.categories.length,
          questionCount,
          kidsCount,
        });
      } catch (err) {
        console.warn(`Quiz-Ordner ${e.name} übersprungen:`, err.message);
      }
    }
    return quizzes.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }

  async load(id) {
    const file = path.join(this.quizDir(id), 'quiz.json');
    const quiz = normalizeQuiz(JSON.parse(await fs.readFile(file, 'utf8')));
    quiz.id = id; // Ordnername ist maßgeblich
    return quiz;
  }

  async save(quiz) {
    const dir = this.quizDir(quiz.id);
    await fs.mkdir(path.join(dir, 'media'), { recursive: true });
    quiz.updatedAt = new Date().toISOString();
    const file = path.join(dir, 'quiz.json');
    // Erst in eindeutige Temp-Datei schreiben, dann atomar umbenennen: kein halb geschriebenes Quiz und keine Kollision.
    await writeFileAtomic(file, JSON.stringify(quiz, null, 2));
    return quiz;
  }

  /** Kopiert einen Quiz-Ordner (Vorlage oder entpackter Import) in die Bibliothek. */
  async installFromFolder(srcDir) {
    const quiz = normalizeQuiz(JSON.parse(await fs.readFile(path.join(srcDir, 'quiz.json'), 'utf8')));
    let id = quiz.id;
    if (await exists(this.quizDir(id))) id = `${id}-${Date.now().toString(36)}`;
    const dest = this.quizDir(id);
    await fs.cp(srcDir, dest, { recursive: true });
    quiz.id = id;
    await this.save(quiz);
    return id;
  }

  async remove(id) {
    await fs.rm(this.quizDir(id), { recursive: true, force: true });
  }

  /** Speichert eine hochgeladene Datei im media-Ordner; liefert den relativen Pfad. */
  async addMedia(id, fileName, bytes) {
    const dir = path.join(this.quizDir(id), 'media');
    await fs.mkdir(dir, { recursive: true });
    const taken = (await fs.readdir(dir)).map((f) => `media/${f}`);
    const rel = mediaFileName(fileName, taken);
    await fs.writeFile(this.mediaPath(id, rel), Buffer.from(bytes));
    return rel;
  }

  async readMedia(id, rel) {
    try {
      return await fs.readFile(this.mediaPath(id, rel));
    } catch {
      return null;
    }
  }

  /** Legt ein importiertes Quiz sicher & atomar an (bei Fehler bleibt ein bestehendes Quiz unverändert erhalten). */
  async importQuiz(quiz, files = []) {
    const q = sanitizeImportedQuiz(normalizeQuiz(quiz));
    const dir = this.quizDir(q.id);
    await fs.mkdir(this.root, { recursive: true });
    const tag = uniqueSuffix();
    const stageDir = path.join(this.root, `.import-${q.id}-${tag}`);
    const backupDir = path.join(this.root, `.backup-${q.id}-${tag}`);
    let movedOld = false;
    try {
      await fs.mkdir(path.join(stageDir, 'media'), { recursive: true });
      for (const f of files) {
        if (!f || !isSafeMediaPath(f.path)) continue;
        const target = path.resolve(stageDir, f.path);
        if (!target.startsWith(stageDir + path.sep)) continue;
        await fs.writeFile(target, Buffer.from(f.bytes));
      }
      q.updatedAt = new Date().toISOString();
      await writeFileAtomic(path.join(stageDir, 'quiz.json'), JSON.stringify(q, null, 2));

      if (await exists(dir)) {
        await fs.rename(dir, backupDir);
        movedOld = true;
      }
      await fs.rename(stageDir, dir);
      if (movedOld) await fs.rm(backupDir, { recursive: true, force: true }).catch(() => {});
      return q.id;
    } catch (err) {
      if (movedOld && !(await exists(dir)) && (await exists(backupDir))) {
        await fs.rename(backupDir, dir).catch(() => {});
      }
      await fs.rm(stageDir, { recursive: true, force: true }).catch(() => {});
      throw err;
    }
  }

  /** Entfernt Mediendateien, die das Quiz nicht mehr benutzt. */
  async pruneMedia(id) {
    const quiz = await this.load(id);
    const used = new Set(collectMedia(quiz));
    const dir = path.join(this.quizDir(id), 'media');
    for (const f of await fs.readdir(dir).catch(() => [])) {
      if (!used.has(`media/${f}`)) await fs.rm(path.join(dir, f), { force: true });
    }
  }

  /** Absoluter Pfad einer Mediendatei – nur innerhalb des Quiz-Ordners erlaubt. */
  mediaPath(id, relPath) {
    const dir = this.quizDir(id);
    const full = path.resolve(dir, relPath);
    if (!full.startsWith(dir + path.sep)) throw new Error('Ungültiger Medienpfad');
    return full;
  }
}

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}
