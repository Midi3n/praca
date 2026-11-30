// Wczytuje ustawienia z pliku "klucz.txt" lub ".env" w folderze aplikacji
// (linie w formacie NAZWA=wartość). Zmienne ustawione w systemie mają pierwszeństwo.
// W "klucz.txt" może też być sam klucz API, bez "ANTHROPIC_API_KEY=".
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

for (const name of ['.env', 'klucz.txt']) {
  let text;
  try { text = fs.readFileSync(path.join(root, name), 'utf8'); } catch { continue; }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/);
    if (m) {
      const val = m[2].replace(/^["']|["']$/g, '');
      if (!process.env[m[1]] && val && !val.includes('wklej')) process.env[m[1]] = val;
    } else if (line.startsWith('sk-ant-') && !process.env.ANTHROPIC_API_KEY) {
      process.env.ANTHROPIC_API_KEY = line;
    }
  }
}
