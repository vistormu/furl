// scroll memory: window positions per route (pathname + search) and scrollTop of inner panes per route
export type Pos = {x: number; y: number};

const windows = new Map<string, Pos>();
const panes = new Map<string, number>();

export const rememberWindow = (key: string, pos: Pos = {x: window.scrollX, y: window.scrollY}) => { windows.set(key, {x: pos.x, y: pos.y}); };
export const recallWindow = (key: string): Pos | undefined => windows.get(key);

/** inner scrollable panes that unmount when the route changes, found in document order */
export const PANE_SELECTOR = '.prim-list, .list-well, .guide-editor textarea';

const paneKey = (route: string, pane: Element, index: number) => `${route}|${pane.className || pane.tagName}|${index}`;

export function rememberPanes(route: string, root: ParentNode) {
  root.querySelectorAll<HTMLElement>(PANE_SELECTOR).forEach((pane, i) => {
    const key = paneKey(route, pane, i);
    if (pane.scrollTop > 0) panes.set(key, pane.scrollTop); else panes.delete(key);
  });
}

export function restorePanes(route: string, root: ParentNode) {
  root.querySelectorAll<HTMLElement>(PANE_SELECTOR).forEach((pane, i) => {
    const top = panes.get(paneKey(route, pane, i));
    if (top !== undefined) pane.scrollTop = top;
  });
}

/** a single named pane (for in-page toggles such as guide read/edit) */
export const rememberPane = (key: string, top: number) => { if (top > 0) panes.set(key, top); else panes.delete(key); };
export const recallPane = (key: string) => panes.get(key) ?? 0;
