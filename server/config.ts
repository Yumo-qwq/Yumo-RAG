import 'dotenv/config';
import path from 'node:path';

function positiveInt(name: string, fallback: number, max: number): number {
  const n = Number(process.env[name] || fallback);
  if (!Number.isInteger(n) || n <= 0 || n > max)
    throw new Error(`${name} 必须是 1–${max} 之间的整数`);
  return n;
}
export const config = {
  knowledgeDir: path.resolve(process.env.KNOWLEDGE_DIR || 'knowledge'),
  dataDir: path.resolve(process.env.DATA_DIR || 'data'),
  port: positiveInt('PORT', 3000, 65535),
  topK: positiveInt('TOP_K', 5, 20),
  chat: {
    baseURL: process.env.CHAT_BASE_URL || 'https://api.deepseek.com',
    apiKey: process.env.CHAT_API_KEY || '',
    model: process.env.CHAT_MODEL || 'deepseek-flash',
    thinking: process.env.CHAT_THINKING === 'true',
  },
  embedding: {
    baseURL: process.env.EMBEDDING_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKey: process.env.EMBEDDING_API_KEY || '',
    model: process.env.EMBEDDING_MODEL || 'qwen3.7-text-embedding',
    batchSize: positiveInt('EMBEDDING_BATCH_SIZE', 10, 20),
  },
};
export const embeddingIdentity = () =>
  JSON.stringify([config.embedding.baseURL, config.embedding.model]);
