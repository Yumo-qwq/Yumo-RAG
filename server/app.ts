import express from 'express';
import { performance } from 'node:perf_hooks';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { config, embeddingIdentity } from './config.js';
import type { Store } from './db.js';
import { embed, complete, streamAnswer } from './provider.js';
import { retrieve } from './retrieve.js';
import type { ChatResult, HistoryMessage } from '../shared/types.js';

function publicError(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  return /^(请|向量|模型没有|Embedding 接口)/.test(message)
    ? message
    : '模型服务请求失败，请检查接口配置、额度及网络连接';
}

export function createApp(store: Store) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '128kb' }));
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
    const rawHistory = req.body?.history ?? [];
    if (
      !Array.isArray(rawHistory) ||
      rawHistory.length > 12 ||
      rawHistory.some(
        (m) =>
          !m ||
          !['user', 'assistant'].includes(m.role) ||
          typeof m.content !== 'string' ||
          m.content.length > 6000,
      )
    ) {
      res.status(400).json({ error: '历史消息格式错误或超出长度限制' });
      return;
    }
    const history: HistoryMessage[] = rawHistory;
    const chunks = store.all();
    if (!chunks.length) {
      res.status(409).json({ error: '知识库尚未索引，请先执行 npm run index' });
      return;
    }
    if (store.meta('embeddingIdentity') !== embeddingIdentity()) {
      res.status(409).json({ error: 'Embedding 配置已变化，请重新运行 npm run index' });
      return;
    }
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    const started = performance.now();
    // Keep the current intent intact while also retrieving for contextual follow-ups.
    const recent = history
      .filter((m) => m.role === 'user')
      .slice(-2)
      .map((m) => m.content.slice(0, 500));
    const query = [...recent, question.trim()].join('\n');
    const vectors = await embed(
      recent.length ? [question.trim(), query] : [question.trim()],
      controller.signal,
    );
    const merged = new Map<string, ReturnType<typeof retrieve>[number]>();
    for (const vector of vectors) {
      for (const hit of retrieve(chunks, vector, config.topK)) {
        if (!merged.has(hit.id) || hit.score > merged.get(hit.id)!.score) merged.set(hit.id, hit);
      }
    }
    const evidence = [...merged.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, config.topK)
      .map((hit, i) => ({ ...hit, citation: i + 1 }));
    const retrievalMs = Math.round(performance.now() - started);
    const context = evidence
      .map(
        (e) =>
          `[${e.citation}] ${e.source} / ${e.heading} / L${e.startLine}–${e.endLine}\n${e.content}`,
      )
      .join('\n\n');
    const trace: ChatResult['trace'] = {
      retrievalMs,
      totalMs: Math.round(performance.now() - started),
      candidates: chunks.length,
      embeddingModel: config.embedding.model,
      chatModel: config.chat.model,
    };
    if (req.get('Accept')?.includes('text/event-stream')) {
      res.set({
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        'X-Accel-Buffering': 'no',
      });
      res.flushHeaders();
      const send = (event: string, data: unknown) => {
        if (!res.destroyed) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };
      const heartbeat = setInterval(() => {
        if (!res.destroyed) res.write(': keepalive\n\n');
      }, 15000);
      try {
        send('sources', { evidence, trace });
        let answer = '';
        for await (const text of streamAnswer(
          question.trim(),
          context,
          history,
          controller.signal,
        )) {
          answer += text;
          send('delta', { text });
        }
        if (!answer.trim()) throw new Error('模型没有返回文本答案');
        trace.totalMs = Math.round(performance.now() - started);
        send('done', { answer, evidence, trace } satisfies ChatResult);
      } catch (error) {
        if (!controller.signal.aborted) send('error', { error: publicError(error) });
      } finally {
        clearInterval(heartbeat);
        res.end();
      }
      return;
    }
    const answer = await complete(question.trim(), context, history, controller.signal);
    trace.totalMs = Math.round(performance.now() - started);
    const result: ChatResult = {
      answer,
      evidence,
      trace,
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
      if (res.destroyed || res.headersSent) return;
      const message = error instanceof Error ? error.message : '请求失败';
      // Do not forward provider errors: some providers echo headers or input content.
      const local = /^(请|向量|模型没有|Embedding 接口)/.test(message);
      const invalidJson = error instanceof SyntaxError && 'body' in error;
      const tooLarge = (error as { type?: string })?.type === 'entity.too.large';
      res.status(tooLarge ? 413 : invalidJson ? 400 : local ? 400 : 502).json({
        error: tooLarge
          ? '消息过长，请开启新对话后重试'
          : invalidJson
            ? '请求 JSON 格式错误'
            : local
              ? message
              : '模型服务请求失败，请检查接口配置、额度及网络连接',
      });
    },
  );
  return app;
}
