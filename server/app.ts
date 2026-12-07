import express from 'express';
import { performance } from 'node:perf_hooks';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { config, embeddingIdentity } from './config.js';
import type { Store } from './db.js';
import { embed, complete } from './provider.js';
import { retrieve } from './retrieve.js';
import type { ChatResult } from '../shared/types.js';

export function createApp(store: Store) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/library', (_req, res) => {
    const documents = store.documents();
    res.json({
      documents,
      indexedAt: store.meta('indexedAt'),
      chunkCount: documents.reduce((n, d) => n + d.chunks, 0),
      chatConfigured: Boolean(config.chat.apiKey && config.chat.model),
      embeddingConfigured: Boolean(config.embedding.apiKey && config.embedding.model),
      indexCompatible: store.meta('embeddingIdentity') === embeddingIdentity(),
    });
  });
  app.post('/api/chat', async (req, res) => {
    const question = req.body?.question;
    if (typeof question !== 'string' || !question.trim() || question.length > 2000) {
      res.status(400).json({ error: '请输入 1–2000 字的问题' });
      return;
    }
    const chunks = store.all();
    if (!chunks.length) {
      res.status(409).json({ error: '知识库尚未索引，请先执行 npm run index' });
      return;
    }
    if (store.meta('embeddingIdentity') !== embeddingIdentity()) {
      res.status(409).json({ error: 'Embedding 配置已变化，请重新运行 npm run index' });
      return;
    }
    const started = performance.now();
    const [vector] = await embed([question.trim()]);
    const evidence = retrieve(chunks, vector!, config.topK);
    const retrievalMs = Math.round(performance.now() - started);
    const context = evidence
      .map(
        (e) =>
          `[${e.citation}] ${e.source} / ${e.heading} / L${e.startLine}–${e.endLine}\n${e.content}`,
      )
      .join('\n\n');
    const answer = await complete(question.trim(), context);
    const result: ChatResult = {
      answer,
      evidence,
      trace: {
        retrievalMs,
        totalMs: Math.round(performance.now() - started),
        candidates: chunks.length,
        embeddingModel: config.embedding.model,
        chatModel: config.chat.model,
      },
    };
    res.json(result);
  });
  app.use('/api', (_req, res) => res.status(404).json({ error: '接口不存在' }));
  const webDist = path.resolve('web/dist');
  if (existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(webDist, 'index.html')));
  }
  app.use(
    (error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      const message = error instanceof Error ? error.message : '请求失败';
      // Do not forward provider errors: some providers echo headers or input content.
      const local = /^(请|向量|模型没有|Embedding 接口)/.test(message);
      const invalidJson = error instanceof SyntaxError && 'body' in error;
      res
        .status(invalidJson ? 400 : local ? 400 : 502)
        .json({
          error: invalidJson
            ? '请求 JSON 格式错误'
            : local
              ? message
              : '模型服务请求失败，请检查接口配置、额度及网络连接',
        });
    },
  );
  return app;
}
