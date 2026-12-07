import type { Evidence } from '../shared/types.js';
import type { StoredChunk } from './db.js';

export function cosine(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length)
    throw new Error('向量维度不一致，请重新运行 npm run index');
  let dot = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! ** 2;
    nb += b[i]! ** 2;
  }
  return na && nb ? Math.max(-1, Math.min(1, dot / Math.sqrt(na * nb))) : 0;
}
export function retrieve(chunks: StoredChunk[], query: number[], k: number): Evidence[] {
  return chunks
    .map(({ vector, ...chunk }) => ({ ...chunk, score: cosine(query, vector) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((chunk, i) => ({ ...chunk, citation: i + 1 }));
}
