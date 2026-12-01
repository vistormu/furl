const nav = (shapes: string) => `<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true" focusable="false">${shapes}</svg>`;
export const NAV_ICONS = {
  home: nav('<path d="M8 1.8 1.5 7.6h2v6.2h3.4V9.5h2.2v4.3h3.4V7.6h2z"/>'),
  puzzles: nav('<rect x="2" y="2" width="5.2" height="5.2"/><rect x="8.8" y="2" width="5.2" height="5.2"/><rect x="2" y="8.8" width="5.2" height="5.2"/><rect x="8.8" y="8.8" width="5.2" height="5.2"/>'),
  collection: nav('<path d="M1.5 3.5h4.8l1.6 1.7h6.6v7.8h-13z"/>'),
  agents: nav('<path d="M8 1.5a2 2 0 0 1 1 3.7V6.5h3.5v6h-9v-6H7V5.2A2 2 0 0 1 8 1.5zM5.5 8.2v1.6h1.6V8.2zm3.4 0v1.6h1.6V8.2z" fill-rule="evenodd"/>'),
  github: nav('<path d="M8 1.2a6.8 6.8 0 0 0-2.15 13.25c.34.06.46-.15.46-.33v-1.2c-1.9.41-2.3-.8-2.3-.8-.31-.8-.76-1-.76-1-.62-.43.05-.42.05-.42.69.05 1.05.71 1.05.71.61 1.05 1.6.75 1.99.57.06-.44.24-.75.43-.92-1.51-.17-3.1-.76-3.1-3.37 0-.75.27-1.35.7-1.83-.07-.17-.3-.87.07-1.8 0 0 .57-.18 1.87.7a6.5 6.5 0 0 1 3.4 0c1.3-.88 1.87-.7 1.87-.7.37.93.14 1.63.07 1.8.44.48.7 1.08.7 1.83 0 2.62-1.6 3.2-3.12 3.36.25.22.47.63.47 1.27v1.88c0 .18.12.4.47.33A6.8 6.8 0 0 0 8 1.2z"/>'),
};
