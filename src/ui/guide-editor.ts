import {actionIcon} from './action-icon.ts';
// The guide `edit` tab: a Cousine markdown editor with a highlight backdrop (the composer's overlay pattern), a
// mandatory `# Title` check and debounced auto-save. Helpers above `mountGuideEditor` are pure, for unit tests.
import * as D from '../domain/index.ts';
import {guideTitleFromBody} from '../storage/guide-codec.ts';
import {sameDismissedToken} from './helpers.ts';
import {Marked, type Token, type Tokens} from 'marked';
import {mathMarked} from '../domain/guide-math.ts';
import {scratchpadMarked} from '../domain/guide-embeds.ts';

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
export function highlightFurl(text: string, catalog?: D.PrimitiveCatalog): string {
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

// `![alt](asset:<id>)` (and any other markdown image) is one muted span; the text itself is unchanged
const images = (text: string) => text.split(/(!\[(?:\\.|[^\]\\])*\]\([^()\s]*\))/).map((part, i) => i % 2 ? span('md-image', part) : esc(part)).join('');
const inline = (line: string) => line.split(/(`[^`]+`)/).map((part, i) => i % 2 ? span('md-code', part) : images(part)).join('');

const mathLexer = new Marked({gfm: true}).use(scratchpadMarked()).use(mathMarked());

/** Locate math with the same lexer as the guide reader, retaining source offsets. */
function mathRanges(text: string): Array<{start: number; end: number}> {
  const ranges: Array<{start: number; end: number}> = [];
  // Marked removes blockquote and list prefixes before lexing their children. Map each
  // resulting line back to its original characters, excluding the container prefixes.
  const containerMap = (raw: string, content: string, map: readonly number[]) => {
    const mapped: number[] = [];
    const rawLines = raw.split('\n'), lines = content.split('\n');
    let rawAt = 0, lineAt = 0;
    for (const line of lines) {
      while (lineAt < rawLines.length) {
        const original = rawLines[lineAt++]!;
        const column = line ? original.lastIndexOf(line) : original.length;
        if (column >= 0) {
          for (let i = 0; i < line.length; i++) mapped.push(map[rawAt + column + i]!);
          rawAt += original.length;
          if (mapped.length < content.length) mapped.push(map[rawAt]!);
          rawAt++;
          break;
        }
        rawAt += original.length + 1;
      }
    }
    return mapped;
  };
  const visit = (tokens: readonly Token[], source: string, map: readonly number[]) => {
    let cursor = 0;
    for (const token of tokens) {
      const offset = source.indexOf(token.raw, cursor);
      // Never search beyond an unmatched token: a later identical token may be in code.
      if (offset < 0) break;
      cursor = offset + token.raw.length;
      const tokenMap = map.slice(offset, cursor);
      if (token.type === 'mathInline' || token.type === 'mathBlock') {
        const start = token.raw.indexOf('$');
        const end = token.type === 'mathBlock' ? token.raw.lastIndexOf('$$') + 2 : token.raw.length;
        for (let i = start; i < end; i++) {
          const point = tokenMap[i];
          if (point === undefined) continue;
          const previous = ranges.at(-1);
          if (previous?.end === point) previous.end++;
          else ranges.push({start: point, end: point + 1});
        }
        continue;
      }
      const nested = token as Token & {tokens?: Token[]; items?: Tokens.ListItem[]; text?: string; header?: Tokens.TableCell[]; rows?: Tokens.TableCell[][]};
      if (nested.header && nested.rows) {
        const lines = token.raw.split('\n');
        let lineOffset = 0;
        for (const [lineIndex, line] of lines.entries()) {
          const cells = lineIndex === 0 ? nested.header : lineIndex >= 2 ? nested.rows[lineIndex - 2] : undefined;
          let column = 0;
          for (const cell of cells ?? []) {
            const at = line.indexOf(cell.text, column);
            if (at < 0) break;
            visit(cell.tokens, cell.text, tokenMap.slice(lineOffset + at, lineOffset + at + cell.text.length));
            column = at + cell.text.length;
          }
          lineOffset += line.length + 1;
        }
      } else if (nested.items) visit(nested.items, token.raw, tokenMap);
      else if (nested.tokens) {
        const container = (token.type === 'blockquote' || token.type === 'list_item') && nested.text !== undefined;
        const childSource = container ? nested.text! : token.raw;
        visit(nested.tokens, childSource, container ? containerMap(token.raw, childSource, tokenMap) : tokenMap);
      }
    }
  };
  // Marked normalizes CRLF before tokenization; retain the corresponding source offsets.
  let normalized = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\r' && text[i + 1] === '\n') continue;
    normalized += text[i];
    map.push(i);
  }
  visit(mathLexer.lexer(normalized), normalized, map);
  return ranges.sort((a, b) => a.start - b.start);
}

/** Add math spans inside existing spans without changing their text or crossing HTML tags. */
function highlightMath(html: string, text: string): string {
  const ranges = mathRanges(text);
  let at = 0, index = 0, active = false, out = '';
  for (const part of html.match(/<[^>]*>|&(?:amp|lt|gt|quot);|[\s\S]/g) ?? []) {
    if (part.startsWith('<')) {
      if (active) { out += '</span>'; active = false; }
      out += part;
      continue;
    }
    while (index < ranges.length && at >= ranges[index]!.end) index++;
    const isMath = index < ranges.length && at >= ranges[index]!.start;
    if (isMath !== active) { out += isMath ? '<span class="md-math">' : '</span>'; active = isMath; }
    out += part;
    at++;
  }
  return out + (active ? '</span>' : '');
}

/** What `accept` offers in the upload picker. */
export const GUIDE_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';

function embedAtCaret(text: string, caret: number): string | null {
  // Mark the caret before lexing so nested fences use the same boundaries as the rendered guide.
  const marker = crypto.randomUUID();
  const marked = text.slice(0, caret) + marker + text.slice(caret);
  const block = D.extractGuideEmbeds(marked).find(({source}) => source.includes(marker));
  return block?.source.replace(marker, '') ?? null;
}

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
    } else if (D.isScratchpadLine(line)) out.push(span('md-fence', line));
    else if (/^ {0,3}#{1,6}([ \t]|$)/.test(line)) out.push(span('md-heading', line));
    else if (/^ {0,3}(-[ \t]*){3,}$/.test(line)) out.push(span('md-separator', line));
    else out.push(inline(line));
  }
  flush();
  return highlightMath(out.join('\n'), text);
}

/** Where an offset lands after `prev` became `next` (one contiguous edit): before the edit it stays, after it it moves by
 * the length change, inside a replaced range it moves to the end of the replacement. */
export function shiftOffset(prev: string, next: string, at: number): number {
  if (prev === next) return at;
  const max = Math.min(prev.length, next.length);
  let head = 0;
  while (head < max && prev[head] === next[head]) head++;
  let tail = 0;
  while (tail < max - head && prev[prev.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  const oldEnd = prev.length - tail, newEnd = next.length - tail;
  return at >= oldEnd ? at + newEnd - oldEnd : at > head ? newEnd : at;
}

/** Image lines placed at `at` in `value`, each on its own line. */
export function placeImageLines(value: string, at: number, snippets: readonly string[]): {at: number; insert: string; text: string} {
  const point = Math.max(0, Math.min(at, value.length));
  const before = value.slice(0, point), after = value.slice(point);
  const insert = (before && !before.endsWith('\n') ? '\n' : '') + snippets.join('\n') + (after.startsWith('\n') ? '' : '\n');
  return {at: point, insert, text: before + insert + after};
}

/**
 * How an upload puts its markdown in: `text` is the body with the lines placed at the point the files arrived at
 * (followed across edits made meanwhile), or null once the editor is gone; `apply` inserts them there and reports
 * whether it could.
 */
export type GuideUploadPlace = {text(snippets: readonly string[]): string | null; apply(snippets: readonly string[]): boolean};

export type GuideEditorOptions = {
  readonly body: string;
  readonly catalog?: D.PrimitiveCatalog;
  library(): readonly D.GuideEmbedLibraryEntry[];
  /** every edit, at once: the caller saves the local draft and schedules sync */
  onChange(body: string): void;
  /** stores picked, dropped or pasted image files and places the markdown for each stored one */
  upload?(files: readonly File[], place: GuideUploadPlace): Promise<void>;
};

export type GuideEditor = {
  readonly element: HTMLElement;
  /** the `upload image` button and its hidden file input, for the caller's action row */
  readonly controls: HTMLElement;
  value(): string; setValue(body: string): void; scroll(): number; setScroll(top: number): void; focused(): boolean; dispose(): void;
};

/** Position a measured visual token inside the editor, accounting for popup dimensions. */
export function guideCompletionPosition(token: {top: number; bottom: number; left: number}, size: {width: number; height: number}, popup: {width: number; height: number}) {
  const top = token.bottom + popup.height > size.height ? token.top - popup.height : token.bottom;
  return {top: Math.max(0, Math.min(top, size.height - popup.height)), left: Math.max(0, Math.min(token.left, Math.max(8, size.width - popup.width)))};
}

/** Measure the character at a source offset across the backdrop's text nodes. */
export function guideTokenRect(pre: HTMLElement, offset: number): DOMRect | null {
  const document = pre.ownerDocument;
  const walker = document.createTreeWalker(pre, 4); // NodeFilter.SHOW_TEXT
  let node: Node | null, remaining = offset;
  while ((node = walker.nextNode())) {
    const length = node.textContent!.length;
    if (remaining < length) break;
    remaining -= length;
  }
  if (!node || remaining < 0) return null;
  const range = document.createRange();
  range.setStart(node, remaining);
  range.setEnd(node, remaining + 1);
  return range.getBoundingClientRect();
}

const imageFiles = (list: FileList | null | undefined) => [...list ?? []];

export function mountGuideEditor(options: GuideEditorOptions): GuideEditor {
  const wrap = document.createElement('div');
  wrap.className = 'guide-editor editor-wrap';
  wrap.innerHTML = `<pre class="highlight" aria-hidden="true"></pre>
    <textarea spellcheck="false" aria-label="Guide markdown" data-testid="guide-editor"></textarea>
    <span id="guide-title-diagnostic" class="diagnostic" role="status"></span>
    <div class="completion" hidden><div class="completion-list" role="listbox" aria-label="Sequence references"></div></div>`;
  const pre = wrap.querySelector('pre')!, area = wrap.querySelector('textarea')!, diag = wrap.querySelector<HTMLElement>('.diagnostic')!;
  const popup = wrap.querySelector<HTMLElement>('.completion')!;
  const list = wrap.querySelector<HTMLElement>('.completion-list')!;
  let selected = -1;
  let dismissed: {start: number; token: string} | undefined;
  // insertion points of uploads in flight, moved along with every change to the text
  const anchors = new Set<{at: number}>();
  let seen = options.body, disposed = false;
  const track = () => {
    const next = area.value;
    for (const anchor of anchors) anchor.at = shiftOffset(seen, next, anchor.at);
    seen = next;
  };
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
  const close = () => { popup.hidden = true; selected = -1; };
  const changed = () => { track(); paint(); options.onChange(area.value); };
  const complete = () => {
    close();
    const caret = area.selectionStart;
    if (caret !== area.selectionEnd) return;
    const before = area.value.slice(0, caret);
    const match = /\$([\p{L}\p{Nd}_-]*)$/u.exec(before);
    if (!match) { dismissed = undefined; return; }
    const start = caret - match[0].length;
    if (dismissed && sameDismissedToken(start, match[0], dismissed.start, dismissed.token)) return;
    dismissed = undefined;
    const source = embedAtCaret(area.value, caret);
    if (source === null) return;
    const end = caret + (/^[\p{L}\p{Nd}_-]*/u.exec(area.value.slice(caret))?.[0].length ?? 0);
    const query = match[1]!.toLowerCase();
    const matches = (name: string, label: string) => name.toLowerCase().startsWith(query) || label.toLowerCase().startsWith(query);
    const choices = new Map<string, {label: string; expression: string}>();
    for (const local of D.parseComposerText(source).definitions) {
      choices.set(local.name, {label: local.name, expression: local.expression});
    }
    const library = options.library();
    const identifier = /^[\p{L}\p{Nd}_-]+$/u;
    for (const entry of library) {
      if (!entry.name) continue;
      const name = identifier.test(entry.name) ? entry.name : D.slugifyName(entry.name);
      if (!identifier.test(name) || choices.has(name) || !matches(name, entry.name)) continue;
      const resolved = D.resolveLibrarySlug(library, name);
      if (resolved.ok && resolved.entry === entry) choices.set(name, {label: entry.name, expression: entry.expression});
    }
    list.replaceChildren();
    for (const [name, {label, expression}] of choices) {
      if (!matches(name, label)) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.role = 'option';
      button.tabIndex = -1;
      button.setAttribute('aria-selected', 'false');
      button.innerHTML = span('completion-name', `$${name}`) + span('completion-body', label === name ? expression : `${label}  ${expression}`);
      button.onmousedown = e => e.preventDefault();
      button.onclick = () => {
        area.setRangeText(`$${name}`, start, end, 'end');
        dismissed = {start, token: `$${name}`};
        close();
        changed();
        area.focus();
      };
      list.append(button);
    }
    if (!list.childElementCount) return;
    // Measure the token in the already wrapped backdrop without changing its contents.
    const token = guideTokenRect(pre, start);
    if (!token) return;
    const bounds = wrap.getBoundingClientRect();
    popup.hidden = false;
    const position = guideCompletionPosition({top: token.top - bounds.top, bottom: token.bottom - bounds.top, left: token.left - bounds.left},
      {width: area.clientWidth, height: area.clientHeight}, {width: popup.offsetWidth, height: popup.offsetHeight});
    popup.style.top = `${position.top}px`;
    popup.style.left = `${position.left}px`;
  };
  area.addEventListener('input', () => { changed(); complete(); });
  area.addEventListener('keydown', e => {
    if (popup.hidden) return;
    if (['Escape', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
      if (e.key === 'Escape') {
        e.preventDefault();
        const match = /\$[\p{L}\p{Nd}_-]*$/u.exec(area.value.slice(0, area.selectionStart));
        if (match) dismissed = {start: match.index, token: match[0]};
      }
      close();
      return;
    }
    const buttons = list.querySelectorAll('button');
    if ((e.key === 'Tab' && !e.shiftKey) || (e.key === 'Enter' && selected >= 0)) {
      e.preventDefault();
      buttons[Math.max(0, selected)]?.click();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const count = buttons.length;
      selected = e.key === 'ArrowDown' ? (selected + 1) % count : (Math.max(0, selected) + count - 1) % count;
      buttons.forEach((b, i) => b.setAttribute('aria-selected', String(i === selected)));
      buttons[selected]?.scrollIntoView({block: 'nearest'});
    }
  });
  area.addEventListener('blur', e => { if (!popup.contains(e.relatedTarget as Node | null)) close(); });
  popup.addEventListener('focusout', e => { if (e.relatedTarget !== area && !popup.contains(e.relatedTarget as Node | null)) close(); });
  area.addEventListener('click', close);

  const controls = document.createElement('span');
  controls.className = 'guide-upload';
  controls.innerHTML = `<button type="button" data-action="upload-image">${actionIcon('upload')}upload image</button>
    <input type="file" accept="${GUIDE_IMAGE_ACCEPT}" multiple hidden aria-label="Image file" data-testid="guide-image-input">`;
  const picker = controls.querySelector('input')!;
  // inserts at the selection the files arrived at, as one block of image lines
  const insert = async (files: File[]) => {
    if (!options.upload || !files.length) return;
    const anchor = {at: area.selectionStart};
    anchors.add(anchor);
    const live = () => !disposed && wrap.isConnected;
    try {
      await options.upload(files, {
        text: snippets => live() ? placeImageLines(area.value, anchor.at, snippets).text : null,
        apply(snippets) {
          if (!live()) return false;
          const {at, insert: lines} = placeImageLines(area.value, anchor.at, snippets);
          // a caret still at the drop point follows the new lines; one the user moved elsewhere stays put
          const follow = area.selectionStart === at && area.selectionEnd === at;
          area.setRangeText(lines, at, at, follow ? 'end' : 'preserve');
          close();
          changed();
          return true;
        },
      });
    } finally { anchors.delete(anchor); }
  };
  controls.querySelector('button')!.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => {
    const files = imageFiles(picker.files);
    picker.value = '';
    void insert(files);
  });
  area.addEventListener('dragover', e => {
    if (options.upload && e.dataTransfer?.types.includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
  });
  area.addEventListener('drop', e => {
    const files = imageFiles(e.dataTransfer?.files);
    if (!options.upload || !files.length) return;
    e.preventDefault();
    void insert(files);
  });
  area.addEventListener('paste', e => {
    const files = imageFiles(e.clipboardData?.files);
    if (!options.upload || !files.length) return;
    e.preventDefault();
    // like a text paste, the selection goes at once; the images follow when stored
    if (area.selectionStart !== area.selectionEnd) {
      area.setRangeText('', area.selectionStart, area.selectionEnd, 'start');
      changed();
    }
    void insert(files);
  });
  if (!options.upload) controls.hidden = true;
  area.addEventListener('scroll', () => { pre.scrollTop = area.scrollTop; diag.style.top = `${4 - area.scrollTop}px`; close(); });
  paint();
  return {
    element: wrap,
    controls,
    value: () => area.value,
    setValue(body) {
      if (body === area.value) return;
      close();
      dismissed = undefined;
      const {selectionStart, selectionEnd} = area;
      area.value = body;
      area.setSelectionRange(Math.min(selectionStart, body.length), Math.min(selectionEnd, body.length));
      track();
      paint();
    },
    scroll: () => area.scrollTop,
    setScroll(top) { area.scrollTop = top; pre.scrollTop = area.scrollTop; diag.style.top = `${4 - area.scrollTop}px`; },
    focused: () => document.activeElement === area,
    dispose: () => { disposed = true; wrap.remove(); controls.remove(); },
  };
}
