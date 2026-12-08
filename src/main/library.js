// Quiz-Bibliothek: jedes Quiz ist ein Ordner <bibliothek>/<quiz-id>/ mit quiz.json und media/.
import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizeQuiz } from '../shared/model.js';

export class Library {
  constructor(root) {
    this.root = root;
  }

  async init(templateDirs = []) {
    await fs.mkdir(this.root, { recursive: true });
    const existing = await this.list();
    if (existing.length === 0) {
      for (const dir of templateDirs) await this.installFromFolder(dir);
    }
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
