import {describe, expect, test} from 'bun:test';
import {chromium} from 'playwright';
import {guideCompletionPosition, guideTokenRect, highlightGuideMarkdown} from '../../src/ui/guide-editor.ts';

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
  test('maps nested display math and table cells back to the original source', () => {
    expect(math('> $$\n> y\n> $$')).toEqual(['$$\n', 'y\n', '$$']);
    expect(math('- $$\n  y\n  $$')).toEqual(['$$\n', 'y\n', '$$']);
    expect(math('|$x$|$y$|\n|-|-|\n|$a$|$b$|')).toEqual(['$x$', '$y$', '$a$', '$b$']);
    expect(math('$$$name$$')).toEqual(['$$$name$$']);
    expect(math('> `same`\n> $x$\n\n```\n$x$\n```')).toEqual(['$x$']);
  });
  test('preserves every source character', () => {
    for (const text of ['# $x$ & <y> "z"\n', '$$\nα & β\n$$\n\n```player\n$name = R\n```', '> $$\n> a & <b>\n> $$', '- $$\n  $name\n  $$', '|$x$|$y$|\n|-|-|', '😀 $x$\r\n\\$x$']) {
      const html = highlightGuideMarkdown(text);
      expect(html).toContain('class="md-math"');
      expect(plain(html)).toBe(text);
    }
  });
});

test('measures token text nodes after entities and across wrapped lines', async () => {
  const browser = await chromium.launch({headless: true});
  try {
    const page = await browser.newPage();
    await page.setContent('<pre style="width:80px;white-space:pre-wrap;overflow-wrap:break-word;font:16px/24px monospace">&amp;&lt;<span>$first</span> long long long long <span>$last</span></pre>');
    const result = await page.evaluate(source => {
      const measure = new Function(`return (${source})`)() as (pre: HTMLElement, offset: number) => DOMRect | null;
      const pre = document.querySelector('pre')!;
      const first = measure(pre, 2)!;
      const last = measure(pre, pre.textContent!.indexOf('$last'))!;
      const start = pre.getBoundingClientRect();
      return {first: {left: first.left, top: first.top}, last: {left: last.left, top: last.top}, start: {left: start.left, top: start.top}, missing: measure(pre, pre.textContent!.length)};
    }, guideTokenRect.toString());
    expect(result.first.left).toBeGreaterThan(result.start.left);
    expect(result.first.top - result.start.top).toBeLessThan(24);
    expect(result.last.top).toBeGreaterThan(result.first.top + 24);
    expect(result.missing).toBeNull();
  } finally { await browser.close(); }
});

test('completion uses the measured visual line and fits within the editor', () => {
  // The token is on visual line 20 and scrollTop is 300, despite only two logical lines.
  const visualTop = 20 * 21 - 300;
  expect(guideCompletionPosition({top: visualTop, bottom: visualTop + 21, left: 40}, {width: 320, height: 390}, {width: 240, height: 100})).toEqual({top: 141, left: 40});
  expect(guideCompletionPosition({top: 360, bottom: 381, left: 300}, {width: 320, height: 390}, {width: 240, height: 100})).toEqual({top: 260, left: 80});
});
