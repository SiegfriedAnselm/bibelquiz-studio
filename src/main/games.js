// Laufende Spielstände: ein JSON pro Quiz, damit nach einem Absturz weitergespielt werden kann.
import fs from 'node:fs/promises';
import path from 'node:path';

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
    await fs.writeFile(file + '.tmp', JSON.stringify(game), 'utf8');
    await fs.rename(file + '.tmp', file);
  }

  async remove(quizId) {
    await fs.rm(this.file(quizId), { force: true });
  }
}
