// Quiz-Bibliothek: jedes Quiz ist ein Ordner <bibliothek>/<quiz-id>/ mit quiz.json und media/.
import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizeQuiz, collectMedia } from '../shared/model.js';
import { mediaFileName, isSafeMediaPath } from '../shared/transfer.js';

/** Vorlagen, die es schon vor .vorlagen.json gab (wurden bei bestehenden Bibliotheken installiert). */
const LEGACY_TEMPLATES = ['beispielquiz'];

export class Library {
  constructor(root) {
    this.root = root;
  }

  async init(templateDirs = []) {
    await fs.mkdir(this.root, { recursive: true });
    // Welche Vorlagen schon einmal installiert wurden, steht in .vorlagen.json. So kommen neue
    // Vorlagen nach einem Update dazu, gelöschte Vorlagen aber nicht wieder.
    const marker = path.join(this.root, '.vorlagen.json');
    let installed = await fs.readFile(marker, 'utf8').then(JSON.parse).catch(() => null);
    if (!Array.isArray(installed)) installed = (await this.list()).length ? LEGACY_TEMPLATES : [];
    const todo = templateDirs.filter((dir) => !installed.includes(path.basename(dir)));
    for (const dir of todo) await this.installFromFolder(dir);
    await fs.writeFile(marker, JSON.stringify([...installed, ...todo.map((d) => path.basename(d))]));
  }

  quizDir(id) {
    if (!/^[\w-]+$/.test(id)) throw new Error(`Ungültige Quiz-ID: ${id}`);
    return path.join(this.root, id);
  }

  async list() {
    const entries = await fs.readdir(this.root, { withFileTypes: true }).catch(() => []);
    const quizzes = [];
    for (const e of entries) {
      if (!e.isDirectory()) continue;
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
    // Erst in Temp-Datei schreiben, dann umbenennen: kein halb geschriebenes Quiz bei Absturz.
    await fs.writeFile(file + '.tmp', JSON.stringify(quiz, null, 2), 'utf8');
    await fs.rename(file + '.tmp', file);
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

  /** Legt ein importiertes Quiz an (überschreibt ein vorhandenes mit gleicher ID). */
  async importQuiz(quiz, files) {
    const q = normalizeQuiz(quiz);
    const dir = this.quizDir(q.id);
    await fs.rm(dir, { recursive: true, force: true });
    await fs.mkdir(path.join(dir, 'media'), { recursive: true });
    for (const f of files) {
      if (isSafeMediaPath(f.path)) await fs.writeFile(this.mediaPath(q.id, f.path), Buffer.from(f.bytes));
    }
    await this.save(q);
    return q.id;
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
