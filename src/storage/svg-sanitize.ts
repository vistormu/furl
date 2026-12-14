// A strict, DOM-free SVG sanitizer. It tokenizes the XML itself (so the server and unit tests can run it), rejects
// malformed or non-SVG input and entity declarations, keeps only static drawing elements and drops scripts,
// `<foreignObject>`, animation, event attributes, script urls and external references. The output is canonical:
// sanitizing it again returns the same text, which lets the server check that an upload was sanitized.

export class SvgError extends Error {}

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

const ELEMENTS = new Set([
  // `<style>` is left out on purpose: stylesheets can import, escape and reassemble directives
  'svg', 'g', 'defs', 'title', 'desc', 'symbol', 'use', 'switch',
  'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'textPath',
  'linearGradient', 'radialGradient', 'stop', 'pattern', 'clipPath', 'mask', 'marker', 'image',
  'filter', 'feBlend', 'feColorMatrix', 'feComponentTransfer', 'feComposite', 'feConvolveMatrix', 'feDiffuseLighting',
  'feDisplacementMap', 'feDistantLight', 'feDropShadow', 'feFlood', 'feFuncA', 'feFuncB', 'feFuncG', 'feFuncR',
  'feGaussianBlur', 'feImage', 'feMerge', 'feMergeNode', 'feMorphology', 'feOffset', 'fePointLight',
  'feSpecularLighting', 'feSpotLight', 'feTile', 'feTurbulence',
]);
const RASTER_DATA = /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=\s]*$/i;

type Attr = {name: string; value: string};
type Node = {name: string; attrs: Attr[]; children: (Node | string)[]};

const decodeEntities = (text: string) => text.replace(/&([^;]*);/g, (_, ref: string) => {
  const named: Record<string, string> = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"};
  if (ref in named) return named[ref]!;
  const m = /^#(?:x([0-9a-f]+)|([0-9]+))$/i.exec(ref);
  const code = m ? parseInt(m[1] ?? m[2]!, m[1] ? 16 : 10) : NaN;
  if (!Number.isFinite(code) || code > 0x10ffff || code === 0) throw new SvgError('unknown entity reference');
  return String.fromCodePoint(code);
});
const checkText = (text: string) => {
  if (/&(?![^;\s&<]*;)/.test(text)) throw new SvgError('bare ampersand');
  return decodeEntities(text);
};

const NAME = /^[A-Za-z_][\w.:-]*/;

function parse(source: string): Node {
  let at = 0;
  const stack: Node[] = [{name: '#document', attrs: [], children: []}];
  let root: Node | undefined;
  const top = () => stack.at(-1)!;
  if (source.charCodeAt(0) === 0xfeff) at = 1;
  while (at < source.length) {
    const lt = source.indexOf('<', at);
    const text = source.slice(at, lt < 0 ? source.length : lt);
    if (text) {
      if (stack.length === 1) { if (text.trim()) throw new SvgError('text outside the root element'); }
      else top().children.push(checkText(text));
    }
    if (lt < 0) break;
    at = lt;
    if (source.startsWith('<!--', at)) {
      const end = source.indexOf('-->', at + 4);
      if (end < 0) throw new SvgError('unterminated comment');
      at = end + 3;
    } else if (source.startsWith('<![CDATA[', at)) {
      const end = source.indexOf(']]>', at + 9);
      if (end < 0 || stack.length === 1) throw new SvgError('misplaced cdata');
      top().children.push(source.slice(at + 9, end));
      at = end + 3;
    } else if (source.startsWith('<?', at)) {
      const end = source.indexOf('?>', at + 2);
      if (end < 0) throw new SvgError('unterminated processing instruction');
      at = end + 2;
    } else if (source.startsWith('<!', at)) {
      // a plain doctype is dropped; an internal subset can declare entities, so it is refused
      const end = source.indexOf('>', at);
      const decl = source.slice(at, end < 0 ? source.length : end);
      if (end < 0 || root || !/^<!DOCTYPE\s/i.test(decl) || decl.includes('[')) throw new SvgError('unsupported declaration');
      at = end + 1;
    } else if (source.startsWith('</', at)) {
      const m = /^<\/([A-Za-z_][\w.:-]*)\s*>/.exec(source.slice(at, at + 256));
      if (!m || stack.length === 1 || top().name !== m[1]) throw new SvgError('mismatched closing tag');
      stack.pop();
      at += m[0].length;
    } else {
      const name = NAME.exec(source.slice(at + 1, at + 257))?.[0];
      if (!name) throw new SvgError('invalid tag');
      at += 1 + name.length;
      const attrs: Attr[] = [];
      for (;;) {
        const space = /^\s*/.exec(source.slice(at, at + 4096))![0].length;
        at += space;
        if (source.startsWith('/>', at) || source[at] === '>') break;
        const attr = NAME.exec(source.slice(at, at + 256))?.[0];
        if (!attr || !space) throw new SvgError('invalid attribute');
        at += attr.length;
        const eq = /^\s*=\s*(["'])/.exec(source.slice(at, at + 4096));
        if (!eq) throw new SvgError('invalid attribute');
        at += eq[0].length;
        const close = source.indexOf(eq[1]!, at);
        if (close < 0) throw new SvgError('unterminated attribute');
        const raw = source.slice(at, close);
        if (raw.includes('<')) throw new SvgError('invalid attribute value');
        if (attrs.some(a => a.name === attr)) throw new SvgError('duplicate attribute');
        attrs.push({name: attr, value: checkText(raw)});
        at = close + 1;
      }
      const node: Node = {name, attrs, children: []};
      if (stack.length === 1) {
        if (root) throw new SvgError('more than one root element');
        root = node;
      }
      top().children.push(node);
      if (source[at] === '>') { stack.push(node); at += 1; } else at += 2;
    }
  }
  if (stack.length !== 1 || !root) throw new SvgError(root ? 'unclosed element' : 'no root element');
  return root;
}

const scrub = (value: string) => value.replace(/[\s\u0000-\u001f]+/g, '').toLowerCase();
// presentation attributes are parsed as css, so a backslash (a css escape) is never let through
const unsafeValue = (value: string) => {
  const v = scrub(value);
  return v.includes('\\') || /(?:java|vb)script:|data:(?!image\/(?:png|jpeg|gif|webp);base64,)|expression\(|@import|-moz-binding|behavior:/.test(v)
    || /url\((?!#[\w-]+\))/.test(v);
};

/** Presentation properties an inline `style` may set; anything else is dropped. */
const STYLE_PROPERTIES = new Set([
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'opacity', 'color', 'stop-color', 'stop-opacity',
  'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline', 'letter-spacing',
  'display', 'visibility', 'clip-path', 'clip-rule', 'mask', 'marker-start', 'marker-mid', 'marker-end',
  'paint-order', 'vector-effect', 'shape-rendering', 'mix-blend-mode', 'flood-color', 'flood-opacity', 'lighting-color',
]);
// plain words, numbers, colours, lists and the rgb/hsl and local url(#id) functions; no escapes, quotes, slashes or at-rules
const STYLE_VALUE = /^[\w#.,%+\s-]*$/;
const STYLE_FUNCTIONS = /\b(?:rgba?|hsla?)\([\w.,%+\s-]*\)|url\(#[\w-]+\)/gi;

/** The inline style reduced to allowlisted `property:value` declarations, canonically joined, or '' when none survive. */
function cleanStyle(style: string): string {
  const out: string[] = [];
  for (const declaration of style.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    const property = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration.slice(colon + 1).trim().replace(/\s+/g, ' ');
    if (!STYLE_PROPERTIES.has(property) || !value || !STYLE_VALUE.test(value.replace(STYLE_FUNCTIONS, ''))) continue;
    out.push(`${property}:${value}`);
  }
  return out.join(';');
}

function clean(node: Node, isRoot: boolean, uses: {xlink: boolean}): Node | null {
  if (!ELEMENTS.has(node.name)) return null;
  if (isRoot && node.name !== 'svg') throw new SvgError('not an svg document');
  const attrs: Attr[] = [];
  for (const {name, value} of node.attrs) {
    const lower = name.toLowerCase();
    if (lower === 'xmlns') {
      if (value !== SVG_NS) { if (isRoot) throw new SvgError('not an svg document'); return null; }
      continue;
    }
    if (lower.startsWith('on') || lower.startsWith('xmlns:')) continue;
    if (name.includes(':') && !name.startsWith('xlink:') && !name.startsWith('xml:')) continue;
    if (lower === 'href' || lower === 'xlink:href') {
      const ok = value.trim().startsWith('#') ? !unsafeValue(value)
        : (node.name === 'image' || node.name === 'feImage') && RASTER_DATA.test(value.trim());
      if (!ok) continue;
      if (lower === 'xlink:href') uses.xlink = true;
      attrs.push({name, value});
      continue;
    }
    if (lower === 'style') {
      const style = cleanStyle(value);
      if (style) attrs.push({name, value:style});
      continue;
    }
    if (unsafeValue(value)) continue;
    if (name.startsWith('xlink:')) uses.xlink = true;
    attrs.push({name, value});
  }
  const children: (Node | string)[] = [];
  for (const child of node.children) {
    if (typeof child === 'string') { if (child) children.push(child); continue; }
    const kept = clean(child, false, uses);
    if (kept) children.push(kept);
  }
  return {name: node.name, attrs, children};
}

const escText = (text: string) => text.replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'})[c]!);
const escAttr = (text: string) => text.replace(/[&<>"\t\n\r]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\t': '&#9;', '\n': '&#10;', '\r': '&#13;'})[c]!);

function serialize(node: Node): string {
  const attrs = node.attrs.map(a => ` ${a.name}="${escAttr(a.value)}"`).join('');
  if (!node.children.length) return `<${node.name}${attrs}/>`;
  const inner = node.children.map(c => typeof c === 'string' ? escText(c) : serialize(c)).join('');
  return `<${node.name}${attrs}>${inner}</${node.name}>`;
}

/** Sanitized, canonical SVG text; throws `SvgError` for malformed or non-SVG input. */
export function sanitizeSvg(source: string): string {
  const uses = {xlink: false};
  const root = clean(parse(source), true, uses);
  if (!root) throw new SvgError('not an svg document');
  root.attrs.unshift(...(uses.xlink ? [{name: 'xmlns:xlink', value: XLINK_NS}] : []));
  root.attrs.unshift({name: 'xmlns', value: SVG_NS});
  return serialize(root);
}
