import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { splitDocument } from '../server/chunk.js';
import { cosine, retrieve } from '../server/retrieve.js';
import { openStore } from '../server/db.js';
import { config, embeddingIdentity } from '../server/config.js';
import { createApp } from '../server/app.js';

test('chunking preserves source lines and handles long lines and CRLF', () => {
  const result = splitDocument(
    'notes.md',
    '# 标题\r\n\r\n第一段\r\n第二行\r\n\r\n## 子标题\r\n' + '字'.repeat(45),
    20,
  );
  assert.equal(result[1]?.startLine, 3);
  assert.equal(result[1]?.endLine, 4);
  assert.equal(result.at(-1)?.heading, '子标题');
  assert.ok(result.every((c) => c.content.length <= 20));
  assert.deepEqual(
    result,
    splitDocument(
      'notes.md',
      '# 标题\r\n\r\n第一段\r\n第二行\r\n\r\n## 子标题\r\n' + '字'.repeat(45),
      20,
    ),
  );
});

test('retrieval orders cosine similarity and rejects mismatched spaces', () => {
  const base = splitDocument('test.md', 'TLB')[0]!;
  const hits = retrieve(
    [
      { ...base, id: 'a', vector: [0, 1] },
      { ...base, id: 'b', vector: [1, 0] },
    ],
    [1, 0],
    1,
  );
  assert.equal(hits[0]?.id, 'b');
  assert.equal(hits[0]?.citation, 1);
  assert.equal(cosine([1, 0], [-1, 0]), -1);
  assert.throws(() => cosine([1], [1, 2]));
});

test('SQLite persists and rolls back failed index replacement', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'yumo-db-'));
  const chunk = { ...splitDocument('notes.md', '原有资料')[0]!, vector: [1, 0] };
  let store = openStore(directory);
  try {
    store.replace([chunk], 'old-model');
    assert.throws(() => store.replace([chunk, chunk], 'new-model'));
    assert.equal(store.meta('embeddingIdentity'), 'old-model');
    store.close();
    store = openStore(directory);
    assert.equal(store.all()[0]?.content, '原有资料');
    assert.equal(store.documents()[0]?.chunks, 1);
  } finally {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('API integrates provider, retrieval and citation; handles setup errors', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'yumo-api-'));
  const store = openStore(directory);
  let receivedContext = '';
  const provider = http.createServer(async (req, res) => {
    let raw = '';
    for await (const part of req) raw += part;
    const body = JSON.parse(raw);
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/v1/embeddings')
      res.end(
        JSON.stringify({
          data: body.input.map((_: string, i: number) => ({ index: i, embedding: [1, 0] })),
        }),
      );
    else {
      receivedContext = body.messages[1].content;
      res.end(JSON.stringify({ choices: [{ message: { content: 'TLB 未命中不一定缺页。[1]' } }] }));
    }
  });
  await new Promise<void>((resolve) => provider.listen(0, '127.0.0.1', resolve));
  const originalChat = { ...config.chat },
    originalEmbedding = { ...config.embedding };
  const providerPort = (provider.address() as import('node:net').AddressInfo).port;
  Object.assign(config.chat, {
    baseURL: `http://127.0.0.1:${providerPort}/v1`,
    apiKey: 'test-key',
    model: 'test-chat',
  });
  Object.assign(config.embedding, {
    baseURL: `http://127.0.0.1:${providerPort}/v1`,
    apiKey: 'test-key',
    model: 'test-embedding',
  });
  const server = createApp(store).listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}`;
  const ask = (question: unknown) =>
    fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
  try {
    assert.equal((await ask('')).status, 400);
    assert.equal((await ask('TLB?')).status, 409);
    store.replace(
      [{ ...splitDocument('notes.md', '# TLB\n\nTLB 未命中不一定缺页。')[1]!, vector: [1, 0] }],
      embeddingIdentity(),
    );
    const response = await ask('TLB 未命中会缺页吗？');
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.evidence[0].source, 'notes.md');
    assert.equal(result.evidence[0].startLine, 3);
    assert.equal(result.evidence[0].score, 1);
    assert.equal(result.trace.candidates, 1);
    assert.ok(receivedContext.includes('[1] notes.md'));
    assert.ok(receivedContext.includes('TLB 未命中不一定缺页。'));
    const status = await (await fetch(`${base}/api/library`)).json();
    assert.equal(status.chatConfigured, true);
    assert.equal(JSON.stringify(status).includes('test-key'), false);
    config.embedding.model = 'different-model';
    assert.equal((await ask('TLB?')).status, 409);
  } finally {
    Object.assign(config.chat, originalChat);
    Object.assign(config.embedding, originalEmbedding);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await new Promise<void>((resolve) => provider.close(() => resolve()));
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
