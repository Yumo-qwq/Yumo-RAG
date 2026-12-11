import express from 'express';
import { existsSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { config, embeddingIdentity } from './config.js';
import type { Store } from './db.js';
import { complete } from './provider.js';
import { prepareAnswer } from './rag.js';
import { streamReply } from './stream.js';
import { HttpError, publicError } from './errors.js';
import type { ChatResult, HistoryMessage, LibraryInfo } from '../shared/types.js';

export function createApp(store: Store) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '128kb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/library', (_req, res) => {
    const documents = store.documents();
    const libraries = new Map<string, LibraryInfo>();
    for (const doc of documents) {
      const separator = doc.source.indexOf('/');
      const id = separator === -1 ? '' : doc.source.slice(0, separator);
      let library = libraries.get(id);
      if (!library) {
        library = { id, documents: [], chunkCount: 0 };
        libraries.set(id, library);
      }
      library.documents.push(doc);
      library.chunkCount += doc.chunks;
    }
    res.json({
      documents,
      libraries: [...libraries.values()].sort(
        (a, b) => Number(!a.id) - Number(!b.id) || a.id.localeCompare(b.id),
      ),
      indexedAt: store.meta('indexedAt'),
      chunkCount: documents.reduce((n, d) => n + d.chunks, 0),
      chatConfigured: Boolean(config.chat.apiKey && config.chat.model),
      embeddingConfigured: Boolean(config.embedding.apiKey && config.embedding.model),
      indexCompatible: store.meta('embeddingIdentity') === embeddingIdentity(),
    });
  });
  app.get('/api/library/document', async (req, res, next) => {
    const source = req.query.source;
    if (typeof source !== 'string' || !source) throw new HttpError(400, '请选择要阅读的资料');
    const missing = new HttpError(404, '资料原文不可用，请刷新资料列表');
    if (!/\.(md|txt)$/i.test(source) || !store.documents().some((doc) => doc.source === source))
      throw missing;

    let filename: string;
    try {
      const root = await realpath(config.knowledgeDir);
      filename = path.resolve(root, source);
      const relative = path.relative(root, filename);
      if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative))
        throw missing;
      if ((await realpath(filename)) !== filename || !(await stat(filename)).isFile())
        throw missing;
    } catch {
      throw missing;
    }
    res.set({ 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
    res.sendFile(filename, { dotfiles: 'allow' }, (error) => {
      if (!error || res.destroyed) return;
      if (res.headersSent) {
        res.destroy();
        return;
      }
      res.removeHeader('Content-Type');
      next('status' in error && error.status === 404 ? missing : new HttpError(500, '读取资料失败，请稍后重试'));
    });
  });
  app.post('/api/chat', async (req, res) => {
    const question = req.body?.question;
    if (typeof question !== 'string' || !question.trim() || question.length > 2000) {
      res.status(400).json({ error: '请输入 1–2000 字的问题' });
      return;
    }
    const libraryId = req.body?.libraryId;
    if (libraryId !== undefined && typeof libraryId !== 'string')
      throw new HttpError(400, '知识库标识格式错误');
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
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    const prepared = await prepareAnswer(
      store, question.trim(), history, controller.signal, libraryId,
    );
    if (req.get('Accept')?.includes('text/event-stream')) {
      await streamReply(res, question.trim(), history, prepared, controller.signal);
      return;
    }
    const answer = await complete(question.trim(), prepared.context, history, controller.signal);
    prepared.trace.totalMs = prepared.elapsed();
    const result: ChatResult = { answer, evidence: prepared.evidence, trace: prepared.trace };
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
      const invalidJson = error instanceof SyntaxError && 'body' in error;
      const tooLarge = (error as { type?: string })?.type === 'entity.too.large';
      res
        .status(
          tooLarge ? 413 : invalidJson ? 400 : error instanceof HttpError ? error.status : 502,
        )
        .json({
          error: tooLarge
            ? '消息过长，请开启新对话后重试'
            : invalidJson
              ? '请求 JSON 格式错误'
              : publicError(error),
        });
    },
  );
  return app;
}
