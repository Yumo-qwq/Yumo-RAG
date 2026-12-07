import { computed, ref } from 'vue';
import type { ChatResult, ChatSources, HistoryMessage } from '../../shared/types';
import { readEvents } from './stream';

export interface Turn {
  id: string;
  question: string;
  result: ChatResult;
  state: 'retrieving' | 'generating' | 'done' | 'cancelled' | 'error';
  error?: string;
}
export function useChat() {
  const turns = ref<Turn[]>([]);
  const busy = ref(false);
  let controller: AbortController | null = null;
  const latest = computed(() => turns.value.at(-1));
  async function send(question: string, retry = false) {
    if (busy.value || !question.trim()) return;
    const previous = retry ? turns.value.slice(0, -1) : turns.value;
    const history: HistoryMessage[] = previous
      .filter((t) => t.state === 'done')
      .slice(-4)
      .flatMap((t) => [
        { role: 'user', content: t.question },
        { role: 'assistant', content: t.result.answer.slice(0, 3000) },
      ]);
    const turn: Turn = {
      id: crypto.randomUUID(),
      question: question.trim(),
      state: 'retrieving',
      result: {
        answer: '',
        evidence: [],
        trace: { retrievalMs: 0, totalMs: 0, candidates: 0, embeddingModel: '', chatModel: '' },
      },
    };
    if (retry) turns.value.pop();
    turns.value.push(turn);
    // Mutate the Vue proxy, so each arriving token renders immediately.
    const current = turns.value.at(-1)!;
    busy.value = true;
    controller = new AbortController();
    let finished = false;
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ question: current.question, history }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || '请求失败');
      }
      if (!response.body) throw new Error('浏览器没有收到回答流');
      await readEvents(response.body, (event, data) => {
        if (event === 'sources') {
          const sources = data as ChatSources;
          current.result.evidence = sources.evidence;
          current.result.trace = sources.trace;
          current.state = 'generating';
        } else if (event === 'delta') current.result.answer += (data as { text: string }).text;
        else if (event === 'done') {
          current.result = data as ChatResult;
          current.state = 'done';
          finished = true;
        } else if (event === 'error') throw new Error((data as { error: string }).error);
      });
      if (!finished) throw new Error('连接提前中断，请重试');
    } catch (error) {
      if (finished) return;
      if (controller.signal.aborted) current.state = 'cancelled';
      else {
        current.state = 'error';
        current.error = error instanceof Error ? error.message : '请求失败，请重试';
      }
    } finally {
      busy.value = false;
      controller = null;
    }
  }
  return {
    turns,
    busy,
    latest,
    send,
    stop: () => controller?.abort(),
    clear: () => {
      if (!busy.value) turns.value = [];
    },
  };
}
