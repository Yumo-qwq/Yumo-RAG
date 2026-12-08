import type { Response } from 'express';
import type { ChatResult, HistoryMessage } from '../shared/types.js';
import { HttpError, publicError } from './errors.js';
import { streamAnswer } from './provider.js';
import type { prepareAnswer } from './rag.js';

export async function streamReply(
  res: Response,
  question: string,
  history: HistoryMessage[],
  prepared: Awaited<ReturnType<typeof prepareAnswer>>,
  signal: AbortSignal,
) {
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
    const { evidence, trace } = prepared;
    send('sources', { evidence, trace });
    let answer = '';
    for await (const text of streamAnswer(question, prepared.context, history, signal)) {
      answer += text;
      send('delta', { text });
    }
    if (!answer.trim()) throw new HttpError(502, '模型没有返回文本答案');
    trace.totalMs = prepared.elapsed();
    send('done', { answer, evidence, trace } satisfies ChatResult);
  } catch (error) {
    if (!signal.aborted) send('error', { error: publicError(error) });
  } finally {
    clearInterval(heartbeat);
    res.end();
  }
}
