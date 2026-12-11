import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';
import taskLists from 'markdown-it-task-lists';
import { math } from './math';

const md = new MarkdownIt({ html: false, linkify: true, breaks: true }).use(taskLists).use(math);
const escape = md.utils.escapeHtml;
md.renderer.rules.fence = (tokens, index) => {
  const token = tokens[index]!;
  const language = token.info.trim().split(/\s+/)[0] || 'text';
  const code = hljs.getLanguage(language)
    ? hljs.highlight(token.content, { language, ignoreIllegals: true }).value
    : escape(token.content);
  return `<div class="code-block"><div class="code-toolbar"><span>${escape(language)}</span><button type="button" data-copy-code="true">复制代码</button></div><pre><code class="hljs">${code}</code></pre></div>`;
};
md.renderer.rules.link_open = (tokens, index, options, _env, renderer) => {
  tokens[index]!.attrSet('target', '_blank');
  tokens[index]!.attrSet('rel', 'noopener noreferrer');
  return renderer.renderToken(tokens, index, options);
};
const renderImage = md.renderer.rules.image!;
md.renderer.rules.image = (tokens, index, options, env, renderer) => {
  tokens[index]!.attrSet('loading', 'lazy');
  tokens[index]!.attrSet('referrerpolicy', 'no-referrer');
  return renderImage(tokens, index, options, env, renderer);
};
// Only inline text tokens can become citations. Code, URLs and Markdown links stay intact.
const renderText = md.renderer.rules.text!;
md.renderer.rules.text = (tokens, index, options, env, renderer) => {
  const token = tokens[index]!;
  const context = (env ?? {}) as { citations?: Set<number>; insideLink?: boolean };
  const allowed = context.citations ?? new Set<number>();
  if (!allowed.size || context.insideLink) return renderText(tokens, index, options, env, renderer);
  return token.content
    .split(/(\[\d+\])/)
    .map((part) => {
      const n = /^\[(\d+)\]$/.exec(part)?.[1];
      return n && allowed.has(Number(n))
        ? `<button type="button" class="citation" data-citation="${n}" aria-label="查看原文引用 ${n}">[${n}]</button>`
        : escape(part);
    })
    .join('');
};
const renderInline = md.renderer.renderInline.bind(md.renderer);
md.renderer.renderInline = (tokens, options, env) => {
  // Markdown links use their own child tokens; suppress citation conversion inside them.
  let linkDepth = 0;
  const context = env ?? {};
  return tokens
    .map((token) => {
      if (token.type === 'link_open') linkDepth++;
      context.insideLink = linkDepth > 0;
      const result = renderInline([token], options, context);
      if (token.type === 'link_close') linkDepth--;
      return result;
    })
    .join('');
};
export function renderMarkdown(content: string, citations: number[] = []) {
  return DOMPurify.sanitize(md.render(content, { citations: new Set(citations) }), {
    USE_PROFILES: { html: true, mathMl: true, svg: true },
    FORBID_TAGS: ['style', 'iframe'],
    ADD_ATTR: ['target', 'rel', 'data-citation', 'data-copy-code'],
  });
}
