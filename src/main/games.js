// Laufende Spielstände: ein JSON pro Quiz, damit nach einem Absturz weitergespielt werden kann.
import fs from 'node:fs/promises';
import path from 'node:path';
import { writeFileAtomic } from './atomic.js';

export class GameStore {
  constructor(root) {
    this.root = root;
  }

  file(quizId) {
    if (!/^[\w-]+$/.test(quizId)) throw new Error(`Ungültige Quiz-ID: ${quizId}`);
    return path.join(this.root, `${quizId}.json`);
  }

  async load(quizId) {
    try {
      return JSON.parse(await fs.readFile(this.file(quizId), 'utf8'));
    } catch {
      return null;
    }
  }

  async save(quizId, game) {
    await fs.mkdir(this.root, { recursive: true });
    const file = this.file(quizId);
    await writeFileAtomic(file, JSON.stringify(game));
  }

  async remove(quizId) {
    await fs.rm(this.file(quizId), { force: true });
  }
}
