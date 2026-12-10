import { appendFileSync } from 'node:fs';

export class FileNotifier {
  constructor(path) {
    this.path = path;
  }

  send(event) {
    appendFileSync(this.path, JSON.stringify(event) + '\n', 'utf8');
  }
}
