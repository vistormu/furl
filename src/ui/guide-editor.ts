// The guide `edit` tab: a Cousine markdown editor with a highlight backdrop (the composer's overlay pattern), a
// mandatory `# Title` check and debounced auto-save. Helpers above `mountGuideEditor` are pure, for unit tests.
import * as D from '../domain/index.ts';
import {guideTitleFromBody} from '../storage/guide-codec.ts';

const esc = (text: string) => text.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]!);
const span = (cls: string, text: string) => `<span class="${cls}">${esc(text)}</span>`;

/** The seed `+ new guide` writes; a guide still holding only it opens in `edit`. */
export const NEW_GUIDE_BODY = '# untitled\n\n';

export function guideDefaultTab(body: string, search: string): 'read' | 'edit' {
  return new URLSearchParams(search).get('edit') === '1' || body === NEW_GUIDE_BODY ? 'edit' : 'read';
}

/** The inline diagnostic for a body without its mandatory leading `# Title`, or null when it has one. */
export function guideTitleProblem(body: string): string | null {
  return guideTitleFromBody(body) === null ? '■ guide needs a # Title heading' : null;
}

/** Highlights furl notation inside an embed block: references, modifiers, the `---` setup line and comments. */
function highlightFurl(text: string, catalog: D.PrimitiveCatalog | undefined): string {
  let out = '', at = 0;
  for (const t of D.tokenizeForHighlight(text, catalog)) {
    out += esc(text.slice(at, t.start));
    const piece = text.slice(t.start, t.end);
    if (t.kind === 'move' || t.kind === 'unknown-move') {
      // a turn's amount suffix is a modifier: `R2` keeps `R` ink and `2` red
      const m = /^(.*?)(\d*)$/u.exec(piece)!;
      const head = m[1] || piece, tail = m[1] ? m[2]! : '';
      out += esc(head) + (tail ? span('token-count', tail) : '');
    } else {
      const cls = t.kind === 'reference' ? 'token-linked' : t.kind === 'setup-separator' ? 'md-separator'
        : t.kind === 'definition' ? 'token-definition' : t.kind === 'count' ? 'token-count' : t.kind === 'inverse' ? 'token-inverse'
        : t.kind === 'comment' || t.kind === 'assign' ? 'token-comment' : t.kind === 'invalid' ? 'token-invalid' : '';
      out += cls ? span(cls, piece) : esc(piece);
    }
    at = t.end;
  }
  return out + esc(text.slice(at));
}

const inline = (line: string) => line.split(/(`[^`]+`)/).map((part, i) => i % 2 ? span('md-code', part) : esc(part)).join('');

/** Markdown source as highlighted HTML for the editor backdrop (same text, only spans added). */
export function highlightGuideMarkdown(text: string, catalog?: D.PrimitiveCatalog): string {
  const lines = text.split('\n');
  const out: string[] = [];
  let fence: {marker: string; furl: boolean; body: string[]} | null = null;
  const flush = () => {
    if (fence?.body.length) out.push(fence.furl ? highlightFurl(fence.body.join('\n'), catalog) : esc(fence.body.join('\n')));
  };
  for (const line of lines) {
    if (fence) {
      const close = new RegExp(`^ {0,3}${fence.marker[0] === '`' ? '`' : '~'}{${fence.marker.length},}[ \\t]*$`);
      if (close.test(line)) { flush(); out.push(span('md-fence', line)); fence = null; }
      else fence.body.push(line);
      continue;
    }
    const open = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (open && !(open[1]![0] === '`' && open[2]!.includes('`'))) {
      fence = {marker: open[1]!, furl: D.guideEmbedKind(open[2]) !== null, body: []};
      out.push(span(fence.furl ? 'md-fence' : 'md-fence-plain', line));
    } else if (/^ {0,3}#{1,6}([ \t]|$)/.test(line)) out.push(span('md-heading', line));
    else if (/^ {0,3}(-[ \t]*){3,}$/.test(line)) out.push(span('md-separator', line));
    else out.push(inline(line));
  }
  flush();
  return out.join('\n');
}

export type GuideEditorOptions = {
  readonly body: string;
  readonly catalog?: D.PrimitiveCatalog;
  /** every edit, at once: the caller saves the local draft and schedules sync */
  onChange(body: string): void;
};

export type GuideEditor = {readonly element: HTMLElement; value(): string; setValue(body: string): void; focused(): boolean; dispose(): void};

export function mountGuideEditor(options: GuideEditorOptions): GuideEditor {
  const wrap = document.createElement('div');
  wrap.className = 'guide-editor editor-wrap';
  wrap.innerHTML = `<pre class="highlight" aria-hidden="true"></pre>
    <textarea spellcheck="false" aria-label="Guide markdown" data-testid="guide-editor"></textarea>
    <span id="guide-title-diagnostic" class="diagnostic" role="status"></span>`;
  const pre = wrap.querySelector('pre')!, area = wrap.querySelector('textarea')!, diag = wrap.querySelector<HTMLElement>('.diagnostic')!;
  area.value = options.body;
  const paint = () => {
    pre.innerHTML = highlightGuideMarkdown(area.value, options.catalog) + '\n';
    pre.scrollTop = area.scrollTop;
    const problem = guideTitleProblem(area.value);
    diag.textContent = problem ?? '';
    diag.style.top = `${4 - area.scrollTop}px`;
    wrap.classList.toggle('has-diagnostic', !!problem);
    area.setAttribute('aria-invalid', String(!!problem));
    if (problem) area.setAttribute('aria-describedby', 'guide-title-diagnostic');
    else area.removeAttribute('aria-describedby');
  };
  area.addEventListener('input', () => { paint(); options.onChange(area.value); });
  area.addEventListener('scroll', () => { pre.scrollTop = area.scrollTop; diag.style.top = `${4 - area.scrollTop}px`; });
  paint();
  return {
    element: wrap,
    value: () => area.value,
    setValue(body) {
      if (body === area.value) return;
      const {selectionStart, selectionEnd} = area;
      area.value = body;
      area.setSelectionRange(Math.min(selectionStart, body.length), Math.min(selectionEnd, body.length));
      paint();
    },
    focused: () => document.activeElement === area,
    dispose: () => wrap.remove(),
  };
}
