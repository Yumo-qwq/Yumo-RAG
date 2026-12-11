<script setup lang="ts">
import { computed, ref } from 'vue';
import { copyText } from './clipboard';
import { renderMarkdown } from './markdown';
const props = withDefaults(defineProps<{ content: string; citations?: number[] }>(), {
  citations: () => [],
});
const emit = defineEmits<{ citation: [number: number] }>();
const html = computed(() => renderMarkdown(props.content, props.citations));
const notice = ref('');
async function interact(event: MouseEvent) {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!button) return;
  if (button.dataset.citation) {
    emit('citation', Number(button.dataset.citation));
    return;
  }
  if (button.dataset.copyCode) {
    try {
      await copyText(
        button.closest('.code-block')?.querySelector('code')?.textContent ?? '',
      );
      notice.value = '代码已复制';
    } catch {
      notice.value = '复制失败，请手动选择代码复制';
    }
    setTimeout(() => {
      notice.value = '';
    }, 2000);
  }
}
</script>
<template>
  <div class="markdown-content" @click="interact" v-html="html"></div>
  <span class="copy-notice" role="status">{{ notice }}</span>
</template>
