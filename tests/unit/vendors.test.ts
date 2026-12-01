import {expect, test} from 'bun:test';
import {snippet, VENDORS, VENDOR_ICONS} from '../../src/agent/vendors.ts';

const url = 'https://furl.example/mcp', token = 'furl_abcdefgh.xyz';
test('each vendor gets its exact setup snippet', () => {
  expect(snippet('claude', url, token)).toBe(`claude mcp add --transport http furl "${url}" --header "Authorization: Bearer ${token}"`);
  expect(snippet('codex', url, token)).toBe(`[mcp_servers.furl]\nurl = "${url}"\nhttp_headers = { Authorization = "Bearer ${token}" }`);
  expect(JSON.parse(snippet('gemini', url, token))).toEqual({mcpServers: {furl: {httpUrl: url, headers: {Authorization: `Bearer ${token}`}}}});
  for (const v of ['cursor', 'other'] as const) expect(JSON.parse(snippet(v, url, token))).toEqual({mcpServers: {furl: {url, headers: {Authorization: `Bearer ${token}`}}}});
});
test('the claude command quotes an ipv6 loopback url', () => {
  expect(snippet('claude', 'http://[::1]:3000/mcp', token)).toBe(`claude mcp add --transport http furl "http://[::1]:3000/mcp" --header "Authorization: Bearer ${token}"`);
});
test('every vendor has an inline icon', () => {
  for (const v of VENDORS) expect(VENDOR_ICONS[v]).toContain(`viewBox="0 0 ${v==='cursor'?'466.73 532.09':v==='other'?'16 16':'24 24'}" width="16" height="16" fill="currentColor"`);
});
