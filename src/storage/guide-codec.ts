import {uuid} from './codec.ts';

export type GuideRecord = {id:string; workspaceId:string; body:string; updatedAt:number};
export type GuideRow = {id:string; revision:number; deleted:boolean; guide:GuideRecord|null};
export type GuideDraft = {version:1; id:string; workspaceId:string; body:string; updatedAt:number};

const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype)
    throw new Error('invalid object');
  return value as Record<string, unknown>;
};
const fields = (value: Record<string, unknown>, names: string[]) => {
  if (Object.keys(value).sort().join(',') !== names.sort().join(',')) throw new Error('invalid fields');
};
function revision(value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('invalid revision');
}

/** The display title: the text of the mandatory leading `# Title` heading, or null when the body has none. */
export function guideTitleFromBody(body: string): string | null {
  // the first non-blank line must be an ATX H1: 0-3 spaces, `#`, a space or tab, then text (an optional closing `#` run is
  // not text, so `# #` is empty; 4+ spaces of indentation make a code block, not a heading)
  const match = /^(?:[ \t]*\r?\n)*( {0,3})#(?:[ \t]+([^\r\n]*))?(?:\r?\n|$)/.exec(body);
  if (!match) return null;
  const text = (match[2] ?? '').trim();
  const title = /^#+$/.test(text) ? '' : text.replace(/[ \t]+#+$/, '').trim();
  return title || null;
}

export function decodeGuide(raw: unknown): GuideRecord {
  const g = object(raw);
  fields(g, ['id', 'workspaceId', 'body', 'updatedAt']);
  uuid(g.id);
  uuid(g.workspaceId);
  if (typeof g.body !== 'string' || false) throw new Error('invalid guide body');
  revision(g.updatedAt);
  return {id:g.id, workspaceId:g.workspaceId, body:g.body, updatedAt:g.updatedAt};
}

export function decodeGuideDraft(raw: unknown): GuideDraft {
  const d = object(raw);
  fields(d, ['version', 'id', 'workspaceId', 'body', 'updatedAt']);
  if (d.version !== 1) throw new Error('unsupported draft version');
  return {version:1, ...decodeGuide({id:d.id, workspaceId:d.workspaceId, body:d.body, updatedAt:d.updatedAt})};
}

export function decodeGuideRows(raw: unknown, top: number): GuideRow[] {
  if (!Array.isArray(raw)) throw new Error('guide snapshot envelope');
  const ids = new Set<string>();
  return raw.map(rawRow => {
    const r = object(rawRow);
    fields(r, ['id', 'revision', 'deleted', 'guide']);
    uuid(r.id);
    revision(r.revision);
    if (r.revision > top || typeof r.deleted !== 'boolean' || ids.has(r.id)) throw new Error('invalid guide record');
    ids.add(r.id);
    if (r.deleted) {
      if (r.guide !== null) throw new Error('invalid guide tombstone');
      return {id:r.id, revision:r.revision, deleted:true, guide:null};
    }
    const guide = decodeGuide(r.guide);
    if (guide.id !== r.id) throw new Error('mismatched guide id');
    return {id:r.id, revision:r.revision, deleted:false, guide};
  });
}
