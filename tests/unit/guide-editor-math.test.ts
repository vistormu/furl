import {describe, expect, test} from 'bun:test';
import {guideCompletionPosition, highlightGuideMarkdown} from '../../src/ui/guide-editor.ts';

const math = (text: string) => [...highlightGuideMarkdown(text).matchAll(/<span class="md-math">([\s\S]*?)<\/span>/g)].map(m => m[1]);
const plain = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&(?:amp|lt|gt|quot);/g, s => ({'&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"'})[s]!);

describe('guide editor math', () => {
  test('highlights inline and single and multiline display math', () => {
    expect(math('a $x+1$ and $$y^2$$')).toEqual(['$x+1$', '$$y^2$$']);
    expect(math('$$ x+y $$\n')).toEqual(['$$ x+y $$']);
    expect(math('$$\nx+y\n\n=z\n$$')).toEqual(['$$\nx+y\n\n=z\n$$']);
  });
  test('obeys escapes, currency, code, fences and scratchpad barriers', () => {
    expect(math('\\$x$ and \\$$x$$ and $5 and `$x$`')).toEqual([]);
    expect(math('```player\n$name = R\n$x$\n```\n\n$x$')).toEqual(['$x$']);
    expect(math('```js\n$x$\n```')).toEqual([]);
    expect(math('$$\nx\n::scratchpad\ny\n$$')).toEqual([]);
    expect(math('$$\nx\n```js\ny\n```\n$$')).toEqual([]);
  });
  test('preserves every source character', () => {
    for (const text of ['', '# $x$ & <y> "z"\n', '$$\nα & β\n$$\n\n```player\n$name = R\n```', '😀 $x$\r\n\\$x$']) {
      expect(plain(highlightGuideMarkdown(text))).toBe(text);
    }
  });
});

test('completion uses the measured visual line and fits within the editor', () => {
  // The token is on visual line 20 and scrollTop is 300, despite only two logical lines.
  const visualTop = 20 * 21 - 300;
  expect(guideCompletionPosition({top: visualTop, bottom: visualTop + 21, left: 40}, {width: 320, height: 390}, {width: 240, height: 100})).toEqual({top: 141, left: 40});
  expect(guideCompletionPosition({top: 360, bottom: 381, left: 300}, {width: 320, height: 390}, {width: 240, height: 100})).toEqual({top: 260, left: 80});
});
