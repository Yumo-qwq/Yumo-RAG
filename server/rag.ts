import { performance } from 'node:perf_hooks';
import { config, embeddingIdentity } from './config.js';
import type { Store } from './db.js';
import { HttpError } from './errors.js';
import { embed } from './provider.js';
import { retrieve } from './retrieve.js';
import type { ChatResult, HistoryMessage } from '../shared/types.js';

export async function prepareAnswer(
  store: Store,
  question: string,
  history: HistoryMessage[],
  signal: AbortSignal,
) {
  const chunks = store.all();
  if (!chunks.length) throw new HttpError(409, '知识库尚未索引，请先执行 npm run index');
  if (store.meta('embeddingIdentity') !== embeddingIdentity()) {
    throw new HttpError(409, 'Embedding 配置已变化，请重新运行 npm run index');
  }
  const started = performance.now();
  const recent = history
    .filter((m) => m.role === 'user')
    .slice(-2)
    .map((m) => m.content.slice(0, 500));
  const queries = recent.length ? [question, [...recent, question].join('\n')] : [question];
  const vectors = await embed(queries, signal);
  const evidence = retrieve(chunks, vectors, config.topK);
  const context = evidence
    .map(
      (e) =>
        `[${e.citation}] ${e.source} / ${e.heading} / L${e.startLine}–${e.endLine}\n${e.content}`,
    )
    .join('\n\n');
  const trace: ChatResult['trace'] = {
    retrievalMs: Math.round(performance.now() - started),
    totalMs: 0,
    candidates: chunks.length,
    embeddingModel: config.embedding.model,
    chatModel: config.chat.model,
  };
  return { evidence, context, trace, elapsed: () => Math.round(performance.now() - started) };
}
