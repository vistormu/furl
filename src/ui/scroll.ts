// scroll memory: window positions per route (pathname + search) and scrollTop of inner panes per route
export type Pos = {x: number; y: number};

const windows = new Map<string, Pos>();
const panes = new Map<string, number>();

export const rememberWindow = (key: string, pos: Pos = {x: window.scrollX, y: window.scrollY}) => { windows.set(key, {x: pos.x, y: pos.y}); };
export const recallWindow = (key: string): Pos | undefined => windows.get(key);

/** inner scrollable panes that unmount when the route changes; each is identified by its role and its place among panes of that role */
export const PANES: readonly {role: string; selector: string}[] = [
  {role: 'prims', selector: '.prim-list'},
  {role: 'library', selector: '.library .list-well'},
  {role: 'composer', selector: '.composer textarea'},
  {role: 'guide', selector: '.guide-editor textarea'},
];

const isHidden = (pane: Element) => !!pane.closest('[hidden]');
const paneKey = (route: string, role: string, i: number) => `${route}|${role}|${i}`;

function eachPane(root: ParentNode, fn: (pane: HTMLElement, role: string, i: number) => void) {
  for (const {role, selector} of PANES) root.querySelectorAll<HTMLElement>(selector).forEach((pane, i) => fn(pane, role, i));
}

/** records every visible pane; a hidden or unrendered pane keeps whatever offset was saved for it */
export function rememberPanes(route: string, root: ParentNode) {
  eachPane(root, (pane, role, i) => {
    if (isHidden(pane)) return;
    const key = paneKey(route, role, i);
    if (pane.scrollTop > 0) panes.set(key, pane.scrollTop); else panes.delete(key);
  });
}

/** visible panes with a saved offset, to be driven there by the caller until they arrive */
export function panesToRestore(route: string, root: ParentNode): {pane: HTMLElement; top: number}[] {
  const found: {pane: HTMLElement; top: number}[] = [];
  eachPane(root, (pane, role, i) => {
    const top = panes.get(paneKey(route, role, i));
    if (top !== undefined && !isHidden(pane)) found.push({pane, top});
  });
  return found;
}

/** a single named pane (for in-page toggles such as guide read/edit) */
export const rememberPane = (key: string, top: number) => { if (top > 0) panes.set(key, top); else panes.delete(key); };
export const recallPane = (key: string) => panes.get(key) ?? 0;

/** Restore immediately and retry only while layout still clamps a target, for at most five frames. */
export function retryScroll(attempt: () => boolean, finish: () => void, schedule: (fn: FrameRequestCallback) => unknown = requestAnimationFrame) {
  let retries = 0;
  const step = () => {
    if (attempt() || retries++ >= 5) { finish(); return; }
    schedule(step);
  };
  step();
}
