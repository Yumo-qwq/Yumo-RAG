import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Chunk, DocumentInfo } from '../shared/types.js';

export interface StoredChunk extends Chunk {
  vector: number[];
}
export function openStore(directory: string) {
  mkdirSync(directory, { recursive: true });
  const db = new Database(path.join(directory, 'knowledge.db'));
  db.pragma('journal_mode = WAL');
  db.exec(`CREATE TABLE IF NOT EXISTS chunks (id TEXT PRIMARY KEY, source TEXT NOT NULL, payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
  const allChunks = db.prepare<[], { payload: string }>(
    'SELECT payload FROM chunks ORDER BY source, rowid',
  );
  const libraryChunks = db.prepare<[string], { payload: string }>(`
    SELECT payload FROM chunks
    WHERE CASE WHEN instr(source, '/') = 0 THEN '' ELSE substr(source, 1, instr(source, '/') - 1) END = ?
    ORDER BY source, rowid
  `);
  const queryChunks = (libraryId?: string) =>
    libraryId === undefined ? allChunks.iterate() : libraryChunks.iterate(libraryId);
  function* iterateChunks(libraryId?: string) {
    for (const row of queryChunks(libraryId)) yield JSON.parse(row.payload) as StoredChunk;
  }
  return {
    all: (libraryId?: string) => Array.from(iterateChunks(libraryId)),
    iterate: iterateChunks,
    hasChunks: (libraryId?: string) => {
      const rows = queryChunks(libraryId);
      try {
        return !rows.next().done;
      } finally {
        rows.return?.();
      }
    },
    documents: () =>
      db
        .prepare('SELECT source, COUNT(*) AS chunks FROM chunks GROUP BY source ORDER BY source')
        .all() as DocumentInfo[],
    meta: (key: string) =>
      (
        db.prepare('SELECT value FROM metadata WHERE key = ?').get(key) as
          { value: string } | undefined
      )?.value ?? null,
    replace: db.transaction((chunks: Iterable<StoredChunk>, identity: string) => {
      db.prepare('DELETE FROM chunks').run();
      const insert = db.prepare('INSERT INTO chunks (id, source, payload) VALUES (?, ?, ?)');
      for (const chunk of chunks) insert.run(chunk.id, chunk.source, JSON.stringify(chunk));
      const meta = db.prepare('INSERT OR REPLACE INTO metadata (key, value) VALUES (?, ?)');
      meta.run('embeddingIdentity', identity);
      meta.run('indexedAt', new Date().toISOString());
    }),
    close: () => db.close(),
  };
}
export type Store = ReturnType<typeof openStore>;
