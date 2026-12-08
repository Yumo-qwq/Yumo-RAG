import type { Evidence } from '../shared/types.js';
import type { StoredChunk } from './db.js';
import { HttpError } from './errors.js';

export function cosine(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length)
    throw new HttpError(409, '向量维度不一致，请重新运行 npm run index');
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
export function retrieve(
  chunks: StoredChunk[],
  queries: number[] | number[][],
  k: number,
): Evidence[] {
  const vectors: number[][] = Array.isArray(queries[0])
    ? (queries as number[][])
    : [queries as number[]];
  return chunks
    .map(({ vector, ...chunk }) => ({
      ...chunk,
      score: Math.max(...vectors.map((query) => cosine(query, vector))),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((chunk, i) => ({ ...chunk, citation: i + 1 }));
}
