import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitDocument } from './chunk.js';
import { config, embeddingIdentity } from './config.js';
import { openStore, type StoredChunk } from './db.js';
import { embed } from './provider.js';

async function scan(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory() && !entry.name.startsWith('.')) files.push(...(await scan(filename)));
    else if (entry.isFile() && /\.(md|txt)$/i.test(entry.name)) files.push(filename);
  }
  return files;
}
export async function ingest() {
  const files = await scan(config.knowledgeDir);
  if (!files.length) throw new Error('knowledge/ 中没有 Markdown 或 TXT 文件；保留现有索引');
  const chunks = [];
  for (const file of files)
    chunks.push(
      ...splitDocument(
        path.relative(config.knowledgeDir, file).split(path.sep).join('/'),
        await readFile(file, 'utf8'),
      ),
    );
  if (!chunks.length) throw new Error('资料内容为空；保留现有索引');
  const stored: StoredChunk[] = [];
  // text-embedding-v4 accepts at most 10 inputs per request.
  const batchSize = 10;
  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize);
    const vectors = await embed(batch.map((chunk) => chunk.content));
    stored.push(...batch.map((chunk, j) => ({ ...chunk, vector: vectors[j]! })));
    console.log(`已向量化 ${stored.length}/${chunks.length} 个片段`);
  }
  if (stored.some((c) => c.vector.length !== stored[0]!.vector.length))
    throw new Error('批次向量维度不一致；保留现有索引');
  const store = openStore(config.dataDir);
  try {
    store.replace(stored, embeddingIdentity());
  } finally {
    store.close();
  }
  console.log(`索引完成：${files.length} 份资料，${stored.length} 个片段。`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  ingest().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
