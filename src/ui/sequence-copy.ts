const copyIcon = (shapes: string) =>
  `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true" focusable="false">${shapes}</svg>`;
const COPY_ICONS = {
  copy: copyIcon('<rect x="5.5" y="5.5" width="8" height="8"/><path d="M10.5 5.5v-3h-8v8h3"/>'),
  copied: copyIcon('<path d="m3 8.5 3.2 3.2L13 4.8" stroke-width="2"/>'),
};
const COPY_FEEDBACK_MS = 1500;

/** Wraps a viewer's turn strips with the compact flat copy button and its screen-reader status. */
export function sequenceStripsHtml(strips: string) {
  return `<div class="seq-strips">${strips}<button type="button" class="seq-copy" aria-label="Copy sequence" title="Copy sequence">${COPY_ICONS.copy}</button><span class="seq-copy-status" role="status" aria-live="polite"></span></div>`;
}

/** Writes to the clipboard, falling back to a hidden textarea where the async API is unavailable. */
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through to the legacy path */ }
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
  document.body.append(field);
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const textField = previous instanceof HTMLInputElement || previous instanceof HTMLTextAreaElement ? previous : null;
  const range = textField ? [textField.selectionStart, textField.selectionEnd, textField.selectionDirection] as const : null;
  field.select();
  try { return document.execCommand("copy"); } catch { return false; }
  finally {
    field.remove();
    if (previous?.isConnected) {
      previous.focus({preventScroll: true});
      if (textField && range && range[0] !== null && range[1] !== null) textField.setSelectionRange(range[0], range[1], range[2] ?? undefined);
    }
  }
}

/**
 * Copies the displayed sequence from the copy button or any non-turn area of the strips; clicks on turn
 * buttons stay with scrubbing. `text()` returns the displayed (inverted, mirrored, simplified) sequence.
 */
export function bindSequenceCopy(root: HTMLElement, text: () => string) {
  const button = root.querySelector<HTMLButtonElement>(".seq-copy")!;
  const status = root.querySelector<HTMLElement>(".seq-copy-status")!;
  let enabled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let generation = 0;
  const settle = () => {
    button.classList.remove("copied");
    button.innerHTML = COPY_ICONS.copy;
    button.ariaLabel = "Copy sequence";
    button.title = "Copy sequence";
    status.textContent = "";
  };
  const copy = async () => {
    const value = text();
    if (!enabled || !value) return;
    const request = ++generation;
    const ok = await writeClipboard(value);
    if (disposed || request !== generation) return;
    clearTimeout(timer);
    const label = ok ? "Copied" : "Copy failed";
    button.classList.toggle("copied", ok);
    button.innerHTML = ok ? COPY_ICONS.copied : COPY_ICONS.copy;
    button.ariaLabel = label;
    button.title = label;
    status.textContent = ok ? "copied" : "copy failed";
    timer = setTimeout(settle, COPY_FEEDBACK_MS);
  };
  const onClick = (event: Event) => {
    const target = event.target as Element;
    const control = target.closest("button");
    if (control === button || (!control && target.closest(".turns"))) void copy();
  };
  root.addEventListener("click", onClick);
  return {
    paint(canCopy: boolean) {
      enabled = canCopy;
      button.disabled = !canCopy;
      root.classList.toggle("can-copy", canCopy);
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      root.removeEventListener("click", onClick);
    },
  };
}
