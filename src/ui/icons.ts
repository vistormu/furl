const nav = (shapes: string) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false">${shapes}</svg>`;
/** Every glyph is solid and fills the same 12×12 box (2 to 14) inside the 16×16 viewBox. */
export const NAV_ICONS = {
  home: nav('<path d="M8 2 2 7.5h1.8V14h3.2v-4h2v4h3.2V7.5H14z"/>'),
  puzzles: nav('<rect x="2" y="2" width="5.2" height="5.2"/><rect x="8.8" y="2" width="5.2" height="5.2"/><rect x="2" y="8.8" width="5.2" height="5.2"/><rect x="8.8" y="8.8" width="5.2" height="5.2"/>'),
  collection: nav('<path d="M2 2.5h4.4L8 4.3h6V13.5H2z"/>'),
  guides: nav('<path d="M2 3h4.5L8 4l1.5-1H14v10H9l-1 1-1-1H2zm1.5 1.5v7h3.75v-7zm5.25 0v7h3.75v-7z" fill-rule="evenodd"/>'),
  settings: nav('<path d="M2 3.2h12v1.6H2zm0 4h12v1.6H2zm0 4h12v1.6H2z"/><rect x="9.5" y="2" width="2.4" height="3.6"/><rect x="4.1" y="6" width="2.4" height="3.6"/><rect x="8.5" y="10" width="2.4" height="3.6"/>'),
  agents: nav('<path d="M8 2a1.5 1.5 0 0 1 .75 2.8V6H14v8H2V6h5.25V4.8A1.5 1.5 0 0 1 8 2zM4.8 8.2v2h2v-2zm4.4 0v2h2v-2z" fill-rule="evenodd"/>'),
  github: nav('<g transform="translate(8 8) scale(.88) translate(-8 -8)"><path d="M8 1.2a6.8 6.8 0 0 0-2.15 13.25c.34.06.46-.15.46-.33v-1.2c-1.9.41-2.3-.8-2.3-.8-.31-.8-.76-1-.76-1-.62-.43.05-.42.05-.42.69.05 1.05.71 1.05.71.61 1.05 1.6.75 1.99.57.06-.44.24-.75.43-.92-1.51-.17-3.1-.76-3.1-3.37 0-.75.27-1.35.7-1.83-.07-.17-.3-.87.07-1.8 0 0 .57-.18 1.87.7a6.5 6.5 0 0 1 3.4 0c1.3-.88 1.87-.7 1.87-.7.37.93.14 1.63.07 1.8.44.48.7 1.08.7 1.83 0 2.62-1.6 3.2-3.12 3.36.25.22.47.63.47 1.27v1.88c0 .18.12.4.47.33A6.8 6.8 0 0 0 8 1.2z"/></g>'),
};
