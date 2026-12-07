<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import type { ChatResult, Evidence, LibraryStatus } from '../../shared/types';

const library = ref<LibraryStatus | null>(null);
const error = ref('');
const question = ref('');
const busy = ref(false);
const active = ref<Evidence | null>(null);
const messages = ref<{ question: string; result: ChatResult }[]>([]);
const conversation = ref<HTMLElement>();
const ready = computed(
  () =>
    !!library.value?.chunkCount &&
    library.value.chatConfigured &&
    library.value.embeddingConfigured &&
    library.value.indexCompatible,
);
const examples = ['TLB 未命中一定会发生缺页吗？', '这份笔记约定的复习顺序是什么？'];

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || '请求失败');
  return payload;
}
async function refresh() {
  error.value = '';
  try {
    library.value = await request<LibraryStatus>('/api/library');
  } catch {
    error.value = '后端连接失败，请确认 npm run dev 已启动。';
  }
}
async function ask(text = question.value) {
  if (!text.trim() || busy.value || !ready.value) return;
  busy.value = true;
  error.value = '';
  try {
    const result = await request<ChatResult>('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: text }),
    });
    messages.value.push({ question: text, result });
    active.value = result.evidence[0] ?? null;
    question.value = '';
    await nextTick();
    conversation.value?.scrollTo({ top: conversation.value.scrollHeight, behavior: 'smooth' });
  } catch (e) {
    error.value = e instanceof Error ? e.message : '请求失败，请稍后重试';
  } finally {
    busy.value = false;
  }
}
function pieces(answer: string) {
  return answer.split(/(\[\d+\])/g).filter(Boolean);
}
function onEnter(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  void ask();
}
function findEvidence(piece: string, result: ChatResult) {
  return /^\[\d+\]$/.test(piece)
    ? result.evidence.find((e) => e.citation === Number(piece.slice(1, -1)))
    : undefined;
}
onMounted(refresh);
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <a class="brand" href="/" aria-label="Yumo RAG 首页"
        ><svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M5 5h9v22H5zM18 5h9v22h-9z" stroke="currentColor" stroke-width="1.5" />
          <path d="M8 11h3m-3 5h3m10-5h3m-3 5h3" stroke="currentColor" stroke-width="1.5" /></svg
        ><span>Yumo <strong>RAG</strong></span></a
      >
      <span class="header-caption">让笔记成为回答的依据。</span>
      <span class="local-status">本地知识库</span>
    </header>

    <main class="workspace">
      <aside class="library-panel" aria-labelledby="library-title">
        <div class="panel-heading">
          <h2 id="library-title">资料</h2>
          <button class="text-button" @click="refresh">刷新</button>
        </div>
        <p class="muted small">
          {{ library?.documents.length ?? 0 }} 份资料 · {{ library?.chunkCount ?? 0 }} 个片段
        </p>
        <ul v-if="library?.documents.length" class="document-list">
          <li v-for="doc in library.documents" :key="doc.source">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"
                stroke="currentColor"
                stroke-width="1.4"
              />
            </svg>
            <div>
              <span class="document-name">{{ doc.source }}</span
              ><span class="muted small">{{ doc.chunks }} 个片段</span>
            </div>
          </li>
        </ul>
        <div v-else class="library-empty">
          <p>从一份笔记开始</p>
          <p class="muted small">
            把 Markdown 或 TXT 放进 <code>knowledge/</code>，建立索引后刷新。
          </p>
        </div>
        <div class="library-footer">
          <span class="muted small">更新资料后，在终端运行</span><code>npm run index</code
          ><span v-if="library?.indexedAt" class="muted small"
            >上次索引 {{ new Date(library.indexedAt).toLocaleString('zh-CN') }}</span
          >
        </div>
      </aside>

      <section class="chat-panel" aria-labelledby="chat-title">
        <div class="panel-heading chat-heading">
          <h1 id="chat-title">与笔记对话</h1>
          <span class="muted small">依据原文，保留出处</span>
        </div>
        <div ref="conversation" class="conversation" aria-live="polite" :aria-busy="busy">
          <div v-if="!messages.length" class="welcome">
            <div class="book-mark" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none">
                <path
                  d="M10 9h12v30H10zM26 9h12v30H26zM14 16h4m-4 7h4m12-7h4m-4 7h4"
                  stroke="currentColor"
                  stroke-width="1.5"
                />
              </svg>
            </div>
            <h2>答案，从你的笔记里来。</h2>
            <p>提出一个问题，查看回答，沿着引用回到原文。</p>
            <div v-if="ready" class="suggestions">
              <button v-for="example in examples" :key="example" @click="ask(example)">
                {{ example }}<span aria-hidden="true">↗</span>
              </button>
            </div>
            <div v-else class="setup-guide">
              <h3>准备本地知识库</h3>
              <ol>
                <li>复制 <code>.env.example</code> 为 <code>.env</code>，填写模型配置。</li>
                <li>将笔记放入 <code>knowledge/</code>，执行 <code>npm run index</code>。</li>
                <li>点击资料栏的“刷新”，开始提问。</li>
              </ol>
              <p v-if="library?.chunkCount && !library.indexCompatible" class="error-text">
                Embedding 配置已变化，请重新建立索引。
              </p>
            </div>
          </div>
          <article v-for="(message, i) in messages" :key="i" class="exchange">
            <h2 class="question">{{ message.question }}</h2>
            <div class="answer">
              <template v-for="(piece, j) in pieces(message.result.answer)" :key="j"
                ><button
                  v-if="findEvidence(piece, message.result)"
                  class="citation"
                  :aria-label="`查看原文引用 ${piece}`"
                  @click="active = findEvidence(piece, message.result)!"
                >
                  {{ piece }}</button
                ><span v-else>{{ piece }}</span></template
              >
            </div>
            <details class="trace">
              <summary>
                查看检索记录 · {{ message.result.evidence.length }} 个片段 ·
                {{ message.result.trace.totalMs }} ms
              </summary>
              <p>
                检索（含问题向量化）{{ message.result.trace.retrievalMs }} ms · 候选
                {{ message.result.trace.candidates }} 个片段
              </p>
              <p>
                Embedding：{{ message.result.trace.embeddingModel }}<br />回答模型：{{
                  message.result.trace.chatModel
                }}
              </p>
              <button
                v-for="item in message.result.evidence"
                :key="item.id"
                class="trace-item"
                @click="active = item"
              >
                <span>[{{ item.citation }}] {{ item.heading }}</span
                ><code>{{ item.score.toFixed(3) }}</code>
              </button>
              <p>分数为余弦相似度，供检查检索结果。</p>
            </details>
          </article>
          <p v-if="busy" class="pending" role="status">正在检索笔记并生成回答…</p>
        </div>
        <div class="composer-area">
          <p v-if="error" class="error-text" role="alert">{{ error }}</p>
          <form class="composer" @submit.prevent="ask()">
            <label class="sr-only" for="question">你的问题</label
            ><textarea
              id="question"
              v-model="question"
              rows="2"
              maxlength="2000"
              :disabled="busy"
              :placeholder="
                ready ? '关于这些笔记，你想了解什么？' : '完成模型配置并建立索引后，即可提问'
              "
              @keydown.enter.exact="onEnter"
            ></textarea
            ><button
              class="send"
              type="submit"
              :disabled="busy || !ready || !question.trim()"
              aria-label="发送问题"
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 19V5m-6 6 6-6 6 6" stroke="currentColor" stroke-width="1.7" />
              </svg>
            </button>
          </form>
          <p class="composer-hint">Enter 发送 · Shift + Enter 换行 · 回答请结合引用核对</p>
        </div>
      </section>

      <aside class="evidence-panel" aria-labelledby="evidence-title">
        <div class="panel-heading">
          <h2 id="evidence-title">原文证据</h2>
          <span v-if="active" class="source-number">[{{ active.citation }}]</span>
        </div>
        <template v-if="active"
          ><p class="source-path">{{ active.source }}</p>
          <h3 class="source-heading">{{ active.heading }}</h3>
          <div class="source-meta">
            <span>L{{ active.startLine }}–{{ active.endLine }}</span
            ><span>相似度 {{ active.score.toFixed(3) }}</span>
          </div>
          <blockquote class="source-text">{{ active.content }}</blockquote>
          <p class="muted small">
            此处展示建立索引时保存的原文快照。修改文件后请重新索引。
          </p></template
        >
        <div v-else class="evidence-empty">
          <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <path
              d="M12 7h17l7 7v27H12zM29 7v8h7M18 23h12m-12 7h8"
              stroke="currentColor"
              stroke-width="1.3"
            />
          </svg>
          <p>每个回答，都有来处。</p>
          <p class="muted small">点击回答里的引用编号，<br />在这里查看对应笔记。</p>
        </div>
      </aside>
    </main>
  </div>
</template>
