import type {MarkedExtension, TokenizerAndRendererExtension, Tokens} from 'marked';

/** A `$...$` or `$$...$$` math span; `tex` is the raw source between the delimiters. */
export type GuideMathToken = Tokens.Generic & {type: 'mathBlock' | 'mathInline'; raw: string; tex: string; display: boolean};

const BLANK_LINE = /\n[ \t]*\n/;
// `$$ ... $$` on one or several lines; blank lines are fine inside, a fence or `::scratchpad` line is not (checked in the tokenizer)
const BLOCK = /^ {0,3}\$\$([\s\S]+?)\$\$[ \t]*(?:\n+|$)/;
const BARRIER_LINE = /^(?:[ \t]*(?:>|[-*+]|\d+[.)]))*[ \t]*(?:`{3,}|~{3,}|::scratchpad[ \t]*$)/m;
const BLOCK_AFTER_NEWLINE = /\n {0,3}\$\$/;
// `$x$`: the opening `$` is not followed by a space, the closing one is not preceded by one or followed by a digit
const INLINE_DISPLAY = /^\$\$(?![\s$])((?:\\[\s\S]|[^\\$`])+?)(?<!\s)\$\$/;
const INLINE = /^\$(?![\s$])((?:\\[\s\S]|[^\\$`])+?)(?<!\s)\$(?!\d)/;

/**
 * Block and inline math as marked extensions, shared by every guide `Marked` instance so block boundaries agree. `render`
 * turns a token into html; without it the extension only lexes (the domain never imports a math renderer).
 */
export function mathMarked(render?: (tex: string, display: boolean) => string): MarkedExtension {
  const renderer = render ? {renderer: (token: Tokens.Generic) => render(token.tex as string, token.display as boolean)} : {};
  const block: TokenizerAndRendererExtension = {
    name: 'mathBlock',
    level: 'block',
    start(src: string) {
      const m = BLOCK_AFTER_NEWLINE.exec(src);
      return m ? m.index + 1 : undefined;
    },
    tokenizer(src: string) {
      const m = BLOCK.exec(src);
      if (!m || !m[1]!.trim() || BARRIER_LINE.test(m[1]!)) return undefined;
      return {type: 'mathBlock', raw: m[0], tex: m[1]!.trim(), display: true};
    },
    ...renderer,
  };
  const inline: TokenizerAndRendererExtension = {
    name: 'mathInline',
    level: 'inline',
    start(src: string) {
      const i = src.indexOf('$');
      return i < 0 ? undefined : i;
    },
    tokenizer(src: string) {
      // `\$$x$$`: the escaped dollar and the run after it are literal text, never an opening delimiter
      const escaped = /^\\\$\$+/.exec(src);
      if (escaped) return {type: 'escape', raw: escaped[0], text: escaped[0].slice(1)};
      const display = INLINE_DISPLAY.exec(src);
      const m = display ?? INLINE.exec(src);
      if (!m || BLANK_LINE.test(m[1]!)) return undefined;
      return {type: 'mathInline', raw: m[0], tex: m[1]!, display: display !== null};
    },
    ...renderer,
  };
  return {extensions: [block, inline]};
}
