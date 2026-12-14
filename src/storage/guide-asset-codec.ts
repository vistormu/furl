// Guide assets: uploaded raster images and sanitized svgs referenced from guide markdown as `![alt](asset:<id>)`.
import {uuid} from './codec.ts';
import {sanitizeSvg, SvgError} from './svg-sanitize.ts';

export const GUIDE_ASSET_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'] as const;
export type GuideAssetMime = typeof GUIDE_ASSET_MIMES[number];
/** decoded bytes */
export const MAX_GUIDE_ASSET_BYTES = 2 * 1024 * 1024;
export const MAX_GUIDE_ASSET_NAME = 255;

export type GuideAsset = {id:string; guideId:string; name:string; mime:GuideAssetMime; data:string; updatedAt:number};
export type GuideAssetRow = {id:string; revision:number; deleted:boolean; asset:GuideAsset|null};

const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype)
    throw new Error('invalid object');
  return value as Record<string, unknown>;
};
const fields = (value: Record<string, unknown>, names: string[]) => {
  if (Object.keys(value).sort().join(',') !== [...names].sort().join(',')) throw new Error('invalid fields');
};
function revision(value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('invalid revision');
}

export const isGuideAssetMime = (value: unknown): value is GuideAssetMime => GUIDE_ASSET_MIMES.includes(value as GuideAssetMime);

/** Decoded byte length of canonical padded base64, or throws. `deep` also checks every character. */
export function base64Size(data: string, deep = true): number {
  if (data.length % 4 || (deep && !/^[A-Za-z0-9+/]*={0,2}$/.test(data))) throw new Error('invalid asset data');
  const pad = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  return data.length / 4 * 3 - pad;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export function base64ToBytes(data: string): Uint8Array<ArrayBuffer> {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** The raster type its magic bytes declare, `image/svg+xml` for text, or null. */
export function sniffGuideAssetMime(head: Uint8Array): GuideAssetMime | null {
  const at = (i: number, ...bytes: number[]) => bytes.every((b, k) => head[i + k] === b);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  // the full six-byte GIF87a or GIF89a signature
  if (at(0, 0x47, 0x49, 0x46, 0x38) && (head[4] === 0x37 || head[4] === 0x39) && head[5] === 0x61) return 'image/gif';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  const text = new TextDecoder().decode(head).replace(/^﻿/, '').trimStart();
  return text.startsWith('<') ? 'image/svg+xml' : null;
}

/**
 * Validates an asset. `deep` (wire puts and local uploads) checks every base64 character, the raster magic bytes
 * and that an svg is already in sanitized form; the shallow check (stored envelopes, every local write) keeps to
 * shape and size so large assets stay cheap.
 */
export function decodeGuideAsset(raw: unknown, deep = true): GuideAsset {
  const a = object(raw);
  fields(a, ['id', 'guideId', 'name', 'mime', 'data', 'updatedAt']);
  uuid(a.id);
  uuid(a.guideId);
  if (typeof a.name !== 'string' || !a.name.trim() || a.name.length > MAX_GUIDE_ASSET_NAME) throw new Error('invalid asset name');
  if (!isGuideAssetMime(a.mime)) throw new Error('unsupported asset type');
  if (typeof a.data !== 'string') throw new Error('invalid asset data');
  const size = base64Size(a.data, deep);
  if (size === 0 || size > MAX_GUIDE_ASSET_BYTES) throw new Error('asset too large');
  revision(a.updatedAt);
  if (deep) {
    if (a.mime === 'image/svg+xml') {
      let text: string;
      try { text = new TextDecoder('utf-8', {fatal: true}).decode(base64ToBytes(a.data)); }
      catch { throw new Error('invalid svg'); }
      let clean: string;
      try { clean = sanitizeSvg(text); }
      catch (error) { throw new Error(error instanceof SvgError ? 'invalid svg' : String(error)); }
      if (clean !== text) throw new Error('unsanitized svg');
    } else if (sniffGuideAssetMime(base64ToBytes(a.data.slice(0, 16))) !== a.mime) throw new Error('mismatched asset type');
  }
  return {id:a.id, guideId:a.guideId, name:a.name, mime:a.mime, data:a.data, updatedAt:a.updatedAt};
}

export function decodeGuideAssetRows(raw: unknown, top: number): GuideAssetRow[] {
  if (!Array.isArray(raw)) throw new Error('guide asset snapshot envelope');
  const ids = new Set<string>();
  return raw.map(rawRow => {
    const r = object(rawRow);
    fields(r, ['id', 'revision', 'deleted', 'asset']);
    uuid(r.id);
    revision(r.revision);
    if (r.revision > top || typeof r.deleted !== 'boolean' || ids.has(r.id)) throw new Error('invalid guide asset record');
    ids.add(r.id);
    if (r.deleted) {
      if (r.asset !== null) throw new Error('invalid guide asset tombstone');
      return {id:r.id, revision:r.revision, deleted:true, asset:null};
    }
    const asset = decodeGuideAsset(r.asset, false);
    if (asset.id !== r.id) throw new Error('mismatched guide asset id');
    return {id:r.id, revision:r.revision, deleted:false, asset};
  });
}

/** Why a picked, dropped or pasted file cannot become a guide asset, or null. */
export function guideAssetFileProblem(file: {type: string; size: number}): string | null {
  if (file.type && !isGuideAssetMime(file.type)) return 'unsupported image type: use png, jpeg, webp, gif or svg';
  if (file.size > MAX_GUIDE_ASSET_BYTES) return 'image is larger than 2 MB';
  if (file.size === 0) return 'image is empty';
  return null;
}

/** Reads a file into a validated asset of `guideId`; svgs are sanitized first. Throws an Error with a user message. */
export async function guideAssetFromFile(file: File, guideId: string, now = Date.now()): Promise<GuideAsset> {
  const problem = guideAssetFileProblem(file);
  if (problem) throw new Error(problem);
  let bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffGuideAssetMime(bytes.subarray(0, 16));
  const mime = isGuideAssetMime(file.type) ? file.type : sniffed;
  if (!mime) throw new Error('unsupported image type: use png, jpeg, webp, gif or svg');
  if (mime === 'image/svg+xml') {
    let text: string;
    try { text = sanitizeSvg(new TextDecoder('utf-8', {fatal: true}).decode(bytes)); }
    catch { throw new Error('svg could not be read'); }
    bytes = new TextEncoder().encode(text);
    if (bytes.length > MAX_GUIDE_ASSET_BYTES) throw new Error('image is larger than 2 MB');
  } else if (sniffed !== mime) throw new Error(`file is not a valid ${mime.slice(6)} image`);
  const name = (file.name || 'image').replace(/[\r\n\t]+/g, ' ').trim().slice(0, MAX_GUIDE_ASSET_NAME) || 'image';
  return decodeGuideAsset({id:crypto.randomUUID(), guideId, name, mime, data:bytesToBase64(bytes), updatedAt:now});
}

/** Markdown that shows an asset: `![name](asset:<id>)` with the alt text escaped. */
export const guideAssetMarkdown = (asset: Pick<GuideAsset, 'id' | 'name'>) =>
  `![${asset.name.replace(/[\\[\]]/g, c => '\\' + c)}](asset:${asset.id})`;
