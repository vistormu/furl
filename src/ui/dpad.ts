// Camera d-pad shared by every 3d cube viewer: 3×3 raised keys with a central reset-view button.
// Directional keys carry `data-step`; the center key carries `data-reset-view`.
const RESET_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true" focusable="false"><path d="M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8z" fill-rule="evenodd"/><rect x="6.25" y="6.25" width="3.5" height="3.5"/></svg>';

export const dpadHtml = (): string => `<div class="dpad" role="group" aria-label="Rotate view">
  <button type="button" class="dpad-up" data-step="up" aria-label="Rotate view up">▲</button>
  <button type="button" class="dpad-left" data-step="left" aria-label="Rotate view left">◄</button>
  <button type="button" class="dpad-reset" data-reset-view aria-label="Reset view" title="Reset view">${RESET_ICON}</button>
  <button type="button" class="dpad-right" data-step="right" aria-label="Rotate view right">►</button>
  <button type="button" class="dpad-down" data-step="down" aria-label="Rotate view down">▼</button>
</div>`;
