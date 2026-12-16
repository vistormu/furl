export const COLLAPSED_KEY = 'furl.collapsed-windows.v1';

let memory = new Set<string>();

/** Window keys are `<route>:<kind>[:<name>]`, so a category named "uncategorized" never meets the built-in uncategorized window. */
export const windowKey = (route: 'puzzles' | 'collection', kind: 'category' | 'single' | 'uncategorized', name = '') =>
  `${route}:${kind}${kind === 'category' ? `:${name.toLowerCase()}` : ''}`;

function read(): Set<string> {
  try {
    const raw = localStorage.getItem(COLLAPSED_KEY);
    if (raw === null) return memory;
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return (memory = new Set(parsed.filter((k): k is string => typeof k === 'string')));
  } catch { /* storage unavailable or corrupt: use what we know */ }
  return memory;
}

export const isCollapsed = (key: string) => read().has(key);

export function setCollapsed(key: string, collapsed: boolean) {
  const keys = new Set(read());
  if (collapsed) keys.add(key); else keys.delete(key);
  memory = keys;
  try {
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...keys]));
  } catch { /* in-memory fallback */ }
}

export function resetCollapsedMemory() { memory = new Set(); }

const CHEVRON = '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true" focusable="false"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';

/** Turns a window's `h2` banner into a collapsible one: the title plus a flat chevron toggle that hides `body`. */
export function makeCollapsible(heading: HTMLElement, body: HTMLElement, key: string, title: string) {
  const id = `window-body-${key.replace(/\W+/g, '-')}`;
  body.id = id;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'window-toggle';
  toggle.setAttribute('aria-controls', id);
  toggle.innerHTML = CHEVRON;
  const name = document.createElement('span');
  name.className = 'window-title';
  name.textContent = title;
  heading.replaceChildren(name, toggle);
  const paint = (collapsed: boolean) => {
    body.hidden = collapsed;
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.title = `${collapsed ? 'Expand' : 'Collapse'} ${title}`;
    toggle.setAttribute('aria-label', toggle.title);
  };
  paint(isCollapsed(key));
  toggle.addEventListener('click', () => {
    const collapsed = !body.hidden;
    setCollapsed(key, collapsed);
    paint(collapsed);
  });
}
