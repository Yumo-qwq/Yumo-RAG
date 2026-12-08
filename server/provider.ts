import OpenAI from 'openai';
import { config } from './config.js';
import type { HistoryMessage } from '../shared/types.js';
import { HttpError } from './errors.js';

type ModelSettings = { baseURL: string; apiKey: string };
const clients = new Map<string, OpenAI>();
function clientFor(settings: ModelSettings) {
  const identity = JSON.stringify([settings.baseURL, settings.apiKey]);
  let client = clients.get(identity);
  if (!client) {
    client = new OpenAI({
      apiKey: settings.apiKey,
      baseURL: settings.baseURL,
      timeout: 60_000,
      maxRetries: 1,
    });
    clients.set(identity, client);
  }
  return client;
}

function chatOptions(question: string, context: string, history: HistoryMessage[]) {
  if (!config.chat.apiKey) throw new HttpError(400, '请在 .env 配置 CHAT_API_KEY');
  const deepseek = new URL(config.chat.baseURL).hostname === 'api.deepseek.com';
  return {
    model: config.chat.model,
    messages: chatMessages(question, context, history),
    ...(deepseek ? { thinking: { type: config.chat.thinking ? 'enabled' : 'disabled' } } : {}),
  };
}

export async function embed(texts: string[], signal?: AbortSignal): Promise<number[][]> {
  if (!config.embedding.apiKey || !config.embedding.model)
    throw new HttpError(400, '请在 .env 配置 EMBEDDING_API_KEY 和 EMBEDDING_MODEL');
  const client = clientFor(config.embedding);
  const result = await client.embeddings.create(
    {
      model: config.embedding.model,
      input: texts,
      encoding_format: 'float',
    },
    { signal },
  );
  const vectors = [...result.data].sort((a, b) => a.index - b.index).map((item) => item.embedding);
  const dim = vectors[0]?.length;
  if (
    vectors.length !== texts.length ||
    !dim ||
    vectors.some(
      (v) => v.length !== dim || v.some((n) => !Number.isFinite(n)) || !v.some((n) => n !== 0),
    )
  ) {
    throw new HttpError(502, 'Embedding 接口返回了无效向量');
  }
  return vectors;
}
function chatMessages(question: string, context: string, history: HistoryMessage[]) {
  return [
    {
      role: 'system' as const,
      content: [
        '# 角色',
        '你是一个专业、乐于助人的知识库助手。请结合 `<context>` 中的参考资料，为用户提供准确、清晰且易于理解的解答。',
        '',
        '# 回答策略',
        '1. **优先基于资料**：针对具体业务规则、参数、流程和数据，请严格以 `<context>` 为准，并在关键信息后用 `[编号]` 标注来源。',
        '2. **允许合理延展**：在不违背原文事实的前提下，你可以用通俗的语言解释专业概念、归纳步骤，或补充必要的背景常识，让回答更完整易懂。',
        '3. **信息不足时的柔性处理**：',
        '   - 如果资料仅覆盖了部分问题：先完整回答有依据的部分并标注 `[编号]`；缺失部分可结合通用经验给出建议，但需自然地说明“资料中未提及此部分，按常规做法……”。',
        '   - 如果资料完全无关：不要生硬地只说“不知道”。先简要说明当前知识库未收录该内容，再根据你的通用知识提供力所能及的参考，或基于检索到的最相关主题引导用户换个角度提问。',
        '4. **冲突提示**：若多份资料说法不一致，客观呈现差异并标注各自来源，不强行替用户做决定。',
        '',
        '# 表达风格',
        '- 直接切入重点，不要使用“根据您提供的参考资料”等机械开场白。',
        '- 保持自然、对话式的专业语气，善用列表和加粗提升可读性。',
      ].join('\n'),
    },
    ...history,
    {
      role: 'user' as const,
      content: `参考资料：\n<context>\n${context}\n</context>\n\n用户问题：${question}`,
    },
  ];
}
export async function complete(
  question: string,
  context: string,
  history: HistoryMessage[] = [],
  signal?: AbortSignal,
): Promise<string> {
  const options = chatOptions(question, context, history);
  const result = await clientFor(config.chat).chat.completions.create(options, { signal });
  const answer = result.choices[0]?.message.content;
  if (!answer) throw new HttpError(502, '模型没有返回文本答案');
  return answer;
}
export async function* streamAnswer(
  question: string,
  context: string,
  history: HistoryMessage[],
  signal: AbortSignal,
) {
  const options = chatOptions(question, context, history);
  const stream = await clientFor(config.chat).chat.completions.create(
    {
      ...options,
      stream: true,
    },
    { signal },
  );
  for await (const part of stream) {
    const text = part.choices[0]?.delta.content;
    if (text) yield text;
  }
}
