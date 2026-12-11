import { createHash } from 'node:crypto';
import type { Chunk } from '../shared/types.js';

// Preserve line ranges; split at blank lines/headings, with a hard character cap.
// Character counts are an initial heuristic, not tokenizer counts.
export function splitDocument(source: string, text: string, maxChars = 700, packParagraphs = false): Chunk[] {
  if (!Number.isInteger(maxChars) || maxChars < 1) throw new Error('maxChars must be positive');
  const lines = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const chunks: Chunk[] = [];
  let heading = source;
  let buffer = '';
  let start = 1;
  let end = 1;
  const flush = () => {
    if (buffer.trim()) {
      const content = buffer.trim();
      const id = createHash('sha256')
        .update(`${source}:${start}:${content}`)
        .digest('hex')
        .slice(0, 24);
      chunks.push({ id, source, heading, startLine: start, endLine: end, content });
    }
    buffer = '';
  };
  lines.forEach((line, i) => {
    const title = /^#{1,6}\s+(.+)/.exec(line);
    if (title) {
      flush();
      heading = title[1]!;
    }
    if (!line.trim()) {
      if (!packParagraphs) flush();
      else if (buffer && !buffer.endsWith('\n')) buffer += '\n';
      return;
    }
    if (buffer && buffer.length + line.length + 1 > maxChars) flush();
    for (let offset = 0; offset < line.length; offset += maxChars) {
      const part = line.slice(offset, offset + maxChars);
      if (!buffer) start = i + 1;
      buffer += (buffer ? '\n' : '') + part;
      end = i + 1;
      if (buffer.length >= maxChars) flush();
    }
  });
  flush();
  return chunks;
}
