import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const required = [
  'index.html',
  'ARCHITECTURE.md',
  'data/craft.json',
  'data/waves.json',
  'data/wind.json',
];

for (const rel of required) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) {
    console.error(`missing: ${rel}`);
    process.exit(1);
  }
  if (rel.endsWith('.json')) JSON.parse(fs.readFileSync(p, 'utf8'));
}

console.log('smoke-check ok');
