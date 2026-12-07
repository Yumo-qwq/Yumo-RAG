import 'dotenv/config';
import path from 'node:path';

function positiveInt(value: string | undefined, fallback: number): number {
  const n = Number(value ?? fallback);
  if (!Number.isInteger(n) || n <= 0) throw new Error('PORT 和 TOP_K 必须是正整数');
  return n;
}
export const config = {
  knowledgeDir: path.resolve(process.env.KNOWLEDGE_DIR || 'knowledge'),
  dataDir: path.resolve(process.env.DATA_DIR || 'data'),
  port: positiveInt(process.env.PORT, 3000),
  topK: Math.min(positiveInt(process.env.TOP_K, 5), 20),
  chat: {
    baseURL: process.env.CHAT_BASE_URL || 'https://api.openai.com/v1',
    apiKey: process.env.CHAT_API_KEY || '',
    model: process.env.CHAT_MODEL || '',
  },
  embedding: {
    baseURL: process.env.EMBEDDING_BASE_URL || 'https://api.openai.com/v1',
    apiKey: process.env.EMBEDDING_API_KEY || '',
    model: process.env.EMBEDDING_MODEL || '',
  },
};
export const embeddingIdentity = () =>
  JSON.stringify([config.embedding.baseURL, config.embedding.model]);
