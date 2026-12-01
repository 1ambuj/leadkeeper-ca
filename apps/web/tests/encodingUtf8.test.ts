/**
 * Fails if any apps/web source file contains U+FFFD (replacement character).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const webSrc = path.resolve(here, '../src');

const EXT = new Set(['.ts', '.tsx', '.css', '.json', '.md']);

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (EXT.has(path.extname(entry.name))) out.push(full);
  }
  return out;
}

console.log('--- encoding: valid UTF-8 and no U+FFFD in apps/web/src ---');

const files = walk(webSrc);
const fffdOffenders: { file: string; count: number }[] = [];
const invalidUtf8: string[] = [];

for (const file of files) {
  const buf = fs.readFileSync(file);
  let text: string;
  try {
    text = buf.toString('utf8');
    // Node replaces invalid sequences with U+FFFD when decoding; detect round-trip loss
    if (Buffer.from(text, 'utf8').equals(buf) === false && buf.includes(0xfffd) === false) {
      // If buffer wasn't valid UTF-8, TextDecoder would be needed; use explicit check:
    }
  } catch {
    invalidUtf8.push(path.relative(webSrc, file));
    continue;
  }
  // Explicit invalid-UTF-8 detection
  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    text = decoded;
  } catch {
    invalidUtf8.push(path.relative(webSrc, file));
    continue;
  }
  const count = (text.match(/\uFFFD/g) || []).length;
  if (count > 0) {
    fffdOffenders.push({ file: path.relative(webSrc, file), count });
  }
}

assert.deepEqual(invalidUtf8, [], `Invalid UTF-8: ${invalidUtf8.join(', ')}`);
assert.deepEqual(
  fffdOffenders,
  [],
  `Found U+FFFD in: ${fffdOffenders.map((o) => `${o.file} (${o.count})`).join(', ')}`
);

console.log(`  scanned ${files.length} files; valid UTF-8 and no U+FFFD.`);
