/**
 * App-wide notice banner: the single place for non-editor errors, warnings and undo toasts.
 * - `undo`: navy, yellow-bordered, auto-dismisses after ~5 s with a single `undo` button.
 * - `error`: crimson, stays until dismissed (`×`) with `role="alert"` and `■` prefix.
 * - `warn`: amber, stays until dismissed (`×`) with `role="status"` and `▲` prefix.
 */
export const UNDO_MS = 5000;

export type BannerKind = 'undo' | 'error' | 'warn';

export type NoticeBanner = {
  /** Destructive-action undo banner; auto-dismisses after ~5 s. */
  undo(message: string, onUndo: () => void): void;
  /** Alias for `undo` kept for call sites that pass an UndoBanner. */
  show(message: string, onUndo: () => void): void;
  /** Non-editor error banner; stays until dismissed. */
  error(message: string): void;
  /** Non-editor warning banner; stays until dismissed. */
  warn(message: string): void;
  /** Clears any active banner. */
  hide(): void;
  /** Clears only non-undo banners (used on route transitions so cross-route undo survives). */
  clearNotices(): void;
};

export type UndoBanner = NoticeBanner;

export function createBanner(slot: HTMLElement): NoticeBanner {
  let timer = 0;
  let currentKind: BannerKind | null = null;

  const hide = () => {
    clearTimeout(timer);
    timer = 0;
    currentKind = null;
    slot.replaceChildren();
  };

  const render = (kind: BannerKind, message: string, action: {label: string; ariaLabel?: string; onClick: () => void}, autoMs?: number) => {
    hide();
    currentKind = kind;
    const banner = document.createElement('div');
    banner.className = kind === 'undo' ? 'notice-banner undo-banner' : `notice-banner notice-${kind}`;
    banner.dataset.kind = kind;
    banner.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    banner.setAttribute('aria-live', kind === 'error' ? 'assertive' : 'polite');

    const text = document.createElement('span');
    text.className = 'notice-text';
    const prefix = kind === 'error' ? '■ ' : kind === 'warn' ? '▲ ' : '';
    text.textContent = `${prefix}${message}`;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = kind === 'undo' ? 'notice-action' : 'notice-dismiss';
    button.textContent = action.label;
    if (action.ariaLabel) button.setAttribute('aria-label', action.ariaLabel);
    button.onclick = () => {
      hide();
      action.onClick();
    };

    banner.append(text, button);
    slot.append(banner);
    if (autoMs) timer = window.setTimeout(hide, autoMs);
  };

  const showUndo = (message: string, onUndo: () => void) =>
    render('undo', message, {label: 'undo', onClick: onUndo}, UNDO_MS);

  return {
    hide,
    clearNotices() {
      if (currentKind && currentKind !== 'undo') hide();
    },
    undo: showUndo,
    show: showUndo,
    error(message: string) {
      render('error', message, {label: '×', ariaLabel: 'Dismiss error', onClick: () => {}});
    },
    warn(message: string) {
      render('warn', message, {label: '×', ariaLabel: 'Dismiss warning', onClick: () => {}});
    },
  };
}

export const createUndoBanner = createBanner;
