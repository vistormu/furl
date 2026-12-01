export const VENDORS = ['claude', 'codex', 'gemini', 'cursor', 'other'] as const;
export type Vendor = typeof VENDORS[number];
export const VENDOR_NAMES: Record<Vendor, string> = {claude: 'Claude', codex: 'Codex', gemini: 'Gemini', cursor: 'Cursor', other: 'Other'};
export const isVendor = (value: unknown): value is Vendor => VENDORS.includes(value as Vendor);

const svg = (shapes: string) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false">${shapes}</svg>`;
/** simple inline marks, one per vendor; `other` and legacy labels share the generic plug */
export const VENDOR_ICONS: Record<Vendor, string> = {
  claude: svg('<path d="M8 1.5l1.2 4.3 4.3-1.3-3 3.2 3 3.2-4.3-1.3L8 14.5 6.8 10.3l-4.3 1.3 3-3.2-3-3.2 4.3 1.3z"/>'),
  codex: svg('<path d="M8 1.2l5.9 3.4v6.8L8 14.8l-5.9-3.4V4.6zM5.2 6l1.8 2-1.8 2 .9.9L9 8 6.1 5.1zM8.6 10.2h2.4v1.1H8.6z" fill-rule="evenodd"/>'),
  gemini: svg('<path d="M8 1c.5 3.9 3.1 6.5 7 7-3.9.5-6.5 3.1-7 7-.5-3.9-3.1-6.5-7-7 3.9-.5 6.5-3.1 7-7z"/>'),
  cursor: svg('<path d="M8 1.3l5.8 3.3v6.8L8 14.7l-5.8-3.3V4.6zm0 3.4L5.1 6.4 8 8.1l2.9-1.7z" fill-rule="evenodd"/>'),
  other: svg('<path d="M5 1.5h1.6v3H5zm4.4 0H11v3H9.4zM3.5 4.5h9v3.2a4.5 4.5 0 0 1-3.7 4.4V15H7.2v-2.9a4.5 4.5 0 0 1-3.7-4.4z"/>'),
};

export function snippet(vendor: Vendor, url: string, token: string): string {
  const header = `Bearer ${token}`;
  switch (vendor) {
    case 'claude': return `claude mcp add --transport http furl "${url}" --header "Authorization: ${header}"`;
    case 'codex': return `[mcp_servers.furl]\nurl = "${url}"\nhttp_headers = { Authorization = "${header}" }`;
    case 'gemini': return JSON.stringify({mcpServers: {furl: {httpUrl: url, headers: {Authorization: header}}}}, null, 2);
    default: return JSON.stringify({mcpServers: {furl: {url, headers: {Authorization: header}}}}, null, 2);
  }
}
