import katex from 'katex';
import type { MarkdownIt } from 'markdown-it';

const delimiters = [
  { open: '$$', close: '$$', display: true },
  { open: '\\[', close: '\\]', display: true },
  { open: '\\(', close: '\\)', display: false },
  { open: '$', close: '$', display: false },
];

function escaped(text: string, position: number) {
  let start = position;
  while (text[start - 1] === '\\') start--;
  return (position - start) % 2 !== 0;
}

function closingAt(text: string, close: string, start: number, end: number) {
  for (
    let at = text.indexOf(close, start);
    at !== -1 && at + close.length <= end;
    at = text.indexOf(close, at + 1)
  ) {
    if (escaped(text, at)) continue;
    // A single dollar followed by a digit is likely the start of a price.
    if (
      close === '$' &&
      (/\s/u.test(text[at - 1] ?? '') || /[\d$]/u.test(text[at + 1] ?? '') || text[at - 1] === '$')
    ) continue;
    return at;
  }
  return -1;
}

export function math(md: MarkdownIt) {
  md.inline.ruler.before('escape', 'math_inline', (state, silent) => {
    const { src, pos, posMax } = state;
    const pair = delimiters.find(({ open }) => src.startsWith(open, pos));
    if (!pair) return false;

    const start = pos + pair.open.length;
    if (pair.open === '$' && /[\s$]/u.test(src[start] ?? '')) return false;
    const newline = src.indexOf('\n', start);
    const end = newline === -1 ? posMax : Math.min(newline, posMax);
    const close = closingAt(src, pair.close, start, end);
    if (close <= start) return false;
    if (!silent) {
      const token = state.push('math_render', '', 0);
      token.content = src.slice(start, close);
      token.markup = pair.open;
    }
    state.pos = close + pair.close.length;
    return true;
  });

  md.block.ruler.before('fence', 'math_block', (state, startLine, endLine, silent) => {
    if (state.sCount[startLine]! - state.blkIndent >= 4) return false;
    const first = state.bMarks[startLine]! + state.tShift[startLine]!;
    const pair = delimiters.find(({ open, display }) => display && state.src.startsWith(open, first));
    if (!pair) return false;

    const lines: string[] = [];
    for (let line = startLine; line < endLine; line++) {
      if (line > startLine && !state.isEmpty(line) && state.sCount[line]! < state.blkIndent) return false;
      const start = state.bMarks[line]! + state.tShift[line]!;
      const text = state.src.slice(start, state.eMarks[line]!);
      const offset = line === startLine ? pair.open.length : 0;
      const close = closingAt(text, pair.close, offset, text.length);
      if (close === -1) {
        lines.push(text.slice(offset));
        continue;
      }
      const content = [...lines, text.slice(offset, close)].join('\n').trim();
      if (!content) return false;
      if (silent) return true;

      const token = state.push('math_render', '', 0);
      token.content = content;
      token.markup = pair.open;
      token.map = [startLine, line + 1];
      state.line = line + 1;

      // Preserve citations or punctuation placed after a closing delimiter.
      const suffix = text.slice(close + pair.close.length).trim();
      if (suffix) {
        state.push('paragraph_open', 'p', 1);
        const inline = state.push('inline', '', 0);
        inline.content = suffix;
        inline.children = [];
        state.push('paragraph_close', 'p', -1);
      }
      return true;
    }
    return false;
  }, { alt: ['paragraph'] });

  md.renderer.rules.math_render = (tokens, index) => {
    const token = tokens[index]!;
    try {
      return katex.renderToString(token.content, {
        displayMode: token.markup === '$$' || token.markup === '\\[',
        throwOnError: false,
        strict: 'ignore',
        trust: false,
        maxSize: 25,
      });
    } catch {
      return md.utils.escapeHtml(token.content);
    }
  };
}
