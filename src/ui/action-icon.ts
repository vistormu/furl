const paths = {
  add: '<path d="M7 2v10M2 7h10"/>',
  delete: '<path d="M2 4h10M5 4V2h4v2M3 4l1 8h6l1-8M6 6v4m2-4v4"/>',
  reset: '<path d="M2 2v4h4M2 6a5 5 0 1 1 0 3"/>',
  upload: '<path d="M7 9V2M4 5l3-3 3 3M2 9v3h10V9"/>',
};

export function actionIcon(name: keyof typeof paths) {
  return `<svg class="action-icon" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}
