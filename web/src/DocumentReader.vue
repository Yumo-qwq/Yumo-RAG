<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import MarkdownContent from './MarkdownContent.vue';

const props = defineProps<{ source: string }>();
defineEmits<{ close: [] }>();
const title = ref<HTMLElement>();
const content = ref<string>();
const error = ref('');
const request = new AbortController();
const original = computed(() => {
  if (!props.source.startsWith('oi-wiki/')) return undefined;
  const page = props.source.slice('oi-wiki/'.length);
  if (page === '00-来源与许可.md') return 'https://oi-wiki.org/';
  const route = page.replace(/(^|\/)index\.md$/i, '$1').replace(/\.md$/i, '/');
  return `https://oi-wiki.org/${route.split('/').map(encodeURIComponent).join('/')}`;
});

async function load() {
  error.value = '';
  try {
    const query = new URLSearchParams({ source: props.source });
    const response = await fetch(`/api/library/document?${query}`, { signal: request.signal });
    if (response.status === 404) {
      error.value = '资料原文不可用，请返回并刷新资料列表。';
      return;
    }
    if (!response.ok) throw new Error();
    content.value = await response.text();
  } catch {
    if (!request.signal.aborted) error.value = '读取资料失败，请重试。';
  }
}

onMounted(() => {
  title.value?.focus();
  void load();
});
onUnmounted(() => request.abort());
</script>

<template>
  <section class="chat-panel document-reader" aria-labelledby="document-title">
    <header class="panel-heading chat-heading">
      <h1 id="document-title" ref="title" tabindex="-1">{{ source }}</h1>
      <div class="reader-actions">
        <a v-if="original" class="text-button" :href="original" target="_blank" rel="noopener noreferrer">OI Wiki 原文</a>
        <button class="text-button" type="button" @click="$emit('close')">返回对话</button>
      </div>
    </header>
    <div class="conversation document-body" tabindex="0" role="region" aria-label="资料正文">
      <article>
        <div v-if="error">
          <p class="error-text" role="alert">{{ error }}</p>
          <button class="text-button" type="button" @click="load">重试</button>
        </div>
        <p v-else-if="content === undefined" class="muted small" role="status">正在读取资料…</p>
        <p v-else-if="!content.trim()" class="muted small">这份资料没有正文。</p>
        <MarkdownContent v-else-if="/\.md$/i.test(source)" :content="content" />
        <div v-else class="document-text">{{ content }}</div>
      </article>
    </div>
  </section>
</template>
