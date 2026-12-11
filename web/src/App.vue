<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import type { Evidence, LibraryStatus } from '../../shared/types';
import { copyText } from './clipboard';
import DocumentReader from './DocumentReader.vue';
import MarkdownContent from './MarkdownContent.vue';
import { useChat, type Turn } from './useChat';

const library = ref<LibraryStatus | null>(null);
const selectedLibrary = ref<string | null>(null);
const currentLibrary = computed(() => library.value?.libraries.find((item) => item.id === selectedLibrary.value));
const libraryName = computed(() => currentLibrary.value?.id || '根目录');
const reading = ref('');
let readerTrigger: HTMLElement | null = null;
const error = ref('');
const question = ref('');
const active = ref<Evidence | null>(null);
const conversation = ref<HTMLElement>();
const input = ref<HTMLTextAreaElement>();
const evidencePanel = ref<HTMLElement>();
const evidenceOpen = ref(false);
const narrow = ref(window.innerWidth <= 1100);
function resized() {
  const next = window.innerWidth <= 1100;
  if (next !== narrow.value) evidenceOpen.value = false;
  narrow.value = next;
}
let citationTrigger: HTMLElement | null = null;
const follow = ref(true);
const copyNotice = ref('');
const confirmClear = ref(false);
const { turns, busy, latest, send, stop, clear } = useChat(selectedLibrary);
const ready = computed(
  () =>
    !!currentLibrary.value?.chunkCount &&
    !!library.value?.chatConfigured &&
    library.value.embeddingConfigured &&
    library.value.indexCompatible,
);
const examples = ['这份资料主要介绍了什么？', '请整理资料中的关键配置，并给出示例。'];
async function refresh() {
  error.value = '';
  try {
    const response = await fetch('/api/library');
    if (!response.ok) throw new Error();
    const updated: LibraryStatus = await response.json();
    library.value = updated;
    if (!updated.libraries.some((item) => item.id === selectedLibrary.value))
      selectedLibrary.value = updated.libraries[0]?.id ?? null;
    if (reading.value && !updated.documents.some((doc) => doc.source === reading.value))
      reading.value = '';
  } catch {
    error.value = '暂时无法连接知识库服务，请稍后刷新资料。';
  }
}
function openDocument(source: string, event: MouseEvent) {
  readerTrigger = event.currentTarget as HTMLElement;
  reading.value = source;
}
async function closeDocument() {
  reading.value = '';
  await nextTick();
  readerTrigger?.focus();
  if (follow.value) void toBottom();
}
async function ask(text = question.value) {
  if (!text.trim() || busy.value || !ready.value) return;
  question.value = '';
  follow.value = true;
  confirmClear.value = false;
  void send(text);
  await nextTick();
  resize();
  input.value?.focus();
}
function onEnter(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229 || event.shiftKey) return;
  event.preventDefault();
  if (!busy.value) void ask();
}
function resize() {
  const el = input.value;
  if (el) {
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 160) + 'px';
  }
}
function trackScroll() {
  const el = conversation.value;
  if (el) follow.value = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
}
async function toBottom() {
  await nextTick();
  conversation.value?.scrollTo({ top: conversation.value.scrollHeight, behavior: 'instant' });
  follow.value = true;
}
async function showEvidence(evidence: Evidence | undefined) {
  if (!evidence) return;
  citationTrigger = document.activeElement as HTMLElement;
  active.value = evidence;
  evidenceOpen.value = true;
  await nextTick();
  if (window.innerWidth <= 1100) evidencePanel.value?.focus();
}
function closeEvidence() {
  evidenceOpen.value = false;
  citationTrigger?.focus();
}
async function toggleEvidence() {
  if (evidenceOpen.value) {
    closeEvidence();
    return;
  }
  citationTrigger = document.activeElement as HTMLElement;
  evidenceOpen.value = true;
  await nextTick();
  evidencePanel.value?.focus();
}
function evidenceKey(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    closeEvidence();
    return;
  }
  if (event.key !== 'Tab' || !narrow.value || !evidenceOpen.value) return;
  const elements = [
    ...(evidencePanel.value?.querySelectorAll<HTMLElement>(
      'button, a[href], input:not([disabled]), [tabindex="0"]',
    ) ?? []),
  ];
  const first = elements[0],
    last = elements.at(-1);
  if (!first || !last) {
    event.preventDefault();
    return;
  }
  if (
    event.shiftKey &&
    (document.activeElement === first || document.activeElement === evidencePanel.value)
  ) {
    event.preventDefault();
    last.focus();
  } else if (
    !event.shiftKey &&
    (document.activeElement === last || document.activeElement === evidencePanel.value)
  ) {
    event.preventDefault();
    first.focus();
  }
}
function selectCitation(turn: Turn, number: number) {
  void showEvidence(turn.result.evidence.find((e) => e.citation === number));
}
function retry() {
  if (latest.value) {
    follow.value = true;
    void send(latest.value.question, true);
  }
}
async function copyAnswer(text: string) {
  try {
    await copyText(text);
    copyNotice.value = '回答已复制';
  } catch {
    copyNotice.value = '复制失败，请手动选择文本复制';
  }
  setTimeout(() => {
    copyNotice.value = '';
  }, 2000);
}
function newConversation() {
  if (turns.value.length && !confirmClear.value) {
    confirmClear.value = true;
    return;
  }
  clear();
  active.value = null;
  evidenceOpen.value = false;
  confirmClear.value = false;
  input.value?.focus();
}
watch(
  () => turns.value.map((t) => t.result.answer + t.state).join(''),
  () => {
    if (follow.value) void toBottom();
  },
);
watch(selectedLibrary, () => {
  reading.value = '';
  active.value = latest.value?.result.evidence[0] ?? null;
  evidenceOpen.value = false;
  confirmClear.value = false;
  void toBottom();
});
watch(
  () => latest.value?.result.evidence,
  (evidence) => {
    if (evidence?.length) active.value = evidence[0] ?? null;
  },
);
onMounted(() => {
  void refresh();
  window.addEventListener('resize', resized);
});
onUnmounted(() => {
  stop();
  window.removeEventListener('resize', resized);
});
</script>

<template>
  <div class="app-shell">
    <header class="app-header" :inert="narrow && evidenceOpen">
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
      <aside class="library-panel" aria-labelledby="library-title" :inert="narrow && evidenceOpen">
        <div class="panel-heading">
          <h2 id="library-title">知识库</h2>
          <button class="text-button" :disabled="busy" @click="refresh">刷新</button>
        </div>
        <select
          v-if="library?.libraries.length"
          v-model="selectedLibrary"
          class="library-select"
          :disabled="busy"
          aria-label="切换知识库"
        >
          <option v-for="item in library.libraries" :key="item.id" :value="item.id">
            {{ item.id || '根目录' }}
          </option>
        </select>
        <p class="muted small">
          {{ currentLibrary?.documents.length ?? 0 }} 份资料 · {{ currentLibrary?.chunkCount ?? 0 }} 个片段
        </p>
        <ul v-if="currentLibrary?.documents.length" class="document-list">
          <li v-for="doc in currentLibrary.documents" :key="doc.source">
            <button
              class="document-button"
              type="button"
              :aria-label="`阅读 ${doc.source}`"
              :aria-current="reading === doc.source ? 'true' : undefined"
              @click="openDocument(doc.source, $event)"
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"
                  stroke="currentColor"
                  stroke-width="1.4"
                />
              </svg>
              <span class="document-label">
                <span class="document-name">{{ currentLibrary.id ? doc.source.slice(currentLibrary.id.length + 1) : doc.source }}</span>
                <span class="muted small">{{ doc.chunks }} 个片段</span>
              </span>
            </button>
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

      <DocumentReader v-if="reading" :key="reading" :source="reading" @close="closeDocument" />
      <section
        v-show="!reading"
        class="chat-panel"
        aria-labelledby="chat-title"
        :inert="narrow && evidenceOpen"
      >
        <div class="panel-heading chat-heading">
          <div>
            <h1 id="chat-title">与笔记对话</h1>
            <span class="muted small">{{
              currentLibrary
                ? `${libraryName}${turns.length ? ` · ${turns.length} 轮对话` : ''}`
                : '基于本地资料的问答'
            }}</span>
          </div>
          <div class="chat-header-actions">
            <button class="text-button evidence-toggle" @click="toggleEvidence">查看证据</button>
            <button class="text-button" :disabled="busy || !turns.length" @click="newConversation">
              {{ confirmClear ? '确认清空' : '新对话' }}
            </button>
            <button v-if="confirmClear" class="text-button" @click="confirmClear = false">
              取消
            </button>
          </div>
        </div>
        <div
          ref="conversation"
          class="conversation"
          role="log"
          aria-label="对话记录"
          @scroll="trackScroll"
        >
          <div v-if="!turns.length" class="welcome">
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
            <p>从一个问题开始，继续追问，沿着引用核对原文。</p>
            <div v-if="ready" class="suggestions">
              <button v-for="example in examples" :key="example" @click="ask(example)">
                {{ example
                }}<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" stroke-width="1.5" />
                </svg>
              </button>
            </div>
            <div v-else class="setup-guide">
              <h3>准备本地知识库</h3>
              <ol>
                <li>在 <code>.env</code> 填写模型配置。</li>
                <li>将笔记放入 <code>knowledge/</code>，执行 <code>npm run index</code>。</li>
                <li>点击资料栏的“刷新”，开始提问。</li>
              </ol>
              <p v-if="library?.chunkCount && !library.indexCompatible" class="error-text">
                Embedding 配置已变化，请重新建立索引。
              </p>
            </div>
          </div>
          <article v-for="(turn, i) in turns" :key="turn.id" class="exchange">
            <div class="user-message">
              <span class="sr-only">你：</span>
              <p>{{ turn.question }}</p>
            </div>
            <div class="assistant-message">
              <div class="assistant-label">
                <span class="assistant-symbol" aria-hidden="true">Y</span><span>Yumo</span
                ><span v-if="turn.state === 'generating'" class="generation-label">正在回答</span>
              </div>
              <MarkdownContent
                v-if="turn.result.answer"
                :content="turn.result.answer"
                :citations="turn.result.evidence.map((e) => e.citation)"
                @citation="selectCitation(turn, $event)"
              />
              <p
                v-if="
                  turn.state === 'retrieving' ||
                  (turn.state === 'generating' && !turn.result.answer)
                "
                class="pending"
                role="status"
              >
                <span class="pending-dot"></span
                >{{ turn.state === 'retrieving' ? '正在检索资料…' : '资料已找到，正在生成回答…' }}
              </p>
              <p v-if="turn.state === 'cancelled'" class="muted small">
                已停止生成{{ turn.result.answer ? '，已保留生成的内容。' : '。' }}
              </p>
              <p v-if="turn.state === 'error'" class="error-text" role="alert">{{ turn.error }}</p>
              <div
                v-if="!['retrieving', 'generating'].includes(turn.state)"
                class="message-actions"
              >
                <button
                  v-if="turn.result.answer"
                  class="text-button"
                  @click="copyAnswer(turn.result.answer)"
                >
                  复制回答
                </button>
                <button
                  v-if="i === turns.length - 1"
                  class="text-button"
                  :disabled="busy"
                  @click="retry"
                >
                  {{ turn.state === 'done' ? '重新生成' : '重试' }}
                </button>
                <span v-if="turn.state === 'done'" class="muted small"
                  >{{ (turn.result.trace.totalMs / 1000).toFixed(1) }} 秒</span
                >
              </div>
              <details v-if="turn.result.evidence.length" class="trace">
                <summary>{{ turn.result.evidence.length }} 处参考资料 · 查看检索记录</summary>
                <p>
                  检索 {{ turn.result.trace.retrievalMs }} ms（含问题向量化）· 候选
                  {{ turn.result.trace.candidates }} 个片段
                </p>
                <p>
                  Embedding：{{ turn.result.trace.embeddingModel }}<br />回答模型：{{
                    turn.result.trace.chatModel
                  }}
                </p>
                <button
                  v-for="item in turn.result.evidence"
                  :key="item.id"
                  class="trace-item"
                  @click="showEvidence(item)"
                >
                  <span>[{{ item.citation }}] {{ item.heading }}</span
                  ><code>{{ item.score.toFixed(3) }}</code>
                </button>
                <p>分数为余弦相似度，供检查检索结果。</p>
              </details>
            </div>
          </article>
        </div>
        <div class="composer-area">
          <button v-if="!follow && turns.length" class="jump-bottom" @click="toBottom">
            回到最新消息
          </button>
          <p v-if="error" class="error-text" role="alert">{{ error }}</p>
          <span class="copy-notice" role="status">{{ copyNotice }}</span>
          <form class="composer" @submit.prevent="ask()">
            <label class="sr-only" for="question">你的问题</label>
            <textarea
              id="question"
              ref="input"
              v-model="question"
              rows="1"
              maxlength="2000"
              :placeholder="
                ready
                  ? turns.length
                    ? '继续追问，或提出新的问题…'
                    : '关于这些资料，你想了解什么？'
                  : '完成模型配置并建立索引后，即可提问'
              "
              @input="resize"
              @keydown.enter.exact="onEnter"
            ></textarea>
            <button v-if="busy" class="send stop" type="button" aria-label="停止生成" @click="stop">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="6" y="6" width="12" height="12" rx="1" fill="currentColor" />
              </svg>
            </button>
            <button
              v-else
              class="send"
              type="submit"
              :disabled="!ready || !question.trim()"
              aria-label="发送问题"
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 19V5m-6 6 6-6 6 6" stroke="currentColor" stroke-width="1.7" />
              </svg>
            </button>
          </form>
          <div class="composer-hint">
            <span>Enter 发送 · Shift + Enter 换行</span><span>{{ question.length }}/2000</span>
          </div>
        </div>
      </section>
      <button
        v-if="evidenceOpen"
        class="evidence-backdrop"
        aria-label="关闭原文证据"
        @click="closeEvidence"
      ></button>
      <aside
        ref="evidencePanel"
        class="evidence-panel"
        :class="{ open: evidenceOpen }"
        :role="narrow ? 'dialog' : 'complementary'"
        :aria-modal="narrow && evidenceOpen ? true : undefined"
        @keydown="evidenceKey"
        tabindex="-1"
        aria-labelledby="evidence-title"
      >
        <div class="panel-heading">
          <h2 id="evidence-title">原文证据</h2>
          <button class="text-button evidence-close" @click="closeEvidence">关闭证据</button>
          <span v-if="active" class="source-number">[{{ active.citation }}]</span>
        </div>
        <template v-if="active"
          ><p class="source-path">{{ active.source }}</p>
          <h3 class="source-heading">{{ active.heading }}</h3>
          <div class="source-meta">
            <span>L{{ active.startLine }}–{{ active.endLine }}</span
            ><span>相似度 {{ active.score.toFixed(3) }}</span>
          </div>
          <div class="source-text"><MarkdownContent :content="active.content" /></div>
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
