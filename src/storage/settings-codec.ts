import {isPaletteId} from '../domain/palette.ts';
import type {Receipt} from './codec.ts';
import {uuid} from './codec.ts';

/** The one synced app settings row shared by every device. */
export const SETTINGS_ID = '00000000-0000-4000-8000-000000000001';

export type AppSettings = {id:string; palette:string};
export type SettingsRow = {id:string; revision:number; deleted:boolean; settings:AppSettings|null};
export type SettingsSyncOp =
  | {table:'settings'; id:string; rowId:string; kind:'put'; fields:AppSettings}
  | {table:'settings'; id:string; rowId:string; kind:'del'};
export type SettingsOutgoing = {table:'settings'; operation:SettingsSyncOp; status:'pending'|'rejected'; receipt?:Receipt; error?:string};

const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype)
    throw new Error('invalid object');
  return value as Record<string, unknown>;
};

/** `known` requires a palette this build ships; stored and remote rows only need a well-formed id so newer presets survive. */
export function decodeAppSettings(raw: unknown, known = true): AppSettings {
  const s = object(raw);
  if (Object.keys(s).sort().join(',') !== 'id,palette') throw new Error('invalid fields');
  uuid(s.id);
  if (s.id !== SETTINGS_ID) throw new Error('invalid settings id');
  if (typeof s.palette !== 'string' || !/^[a-z0-9-]{1,32}$/.test(s.palette) || (known && !isPaletteId(s.palette)))
    throw new Error('invalid palette');
  return {id:s.id, palette:s.palette};
}

export function decodeSettingsRows(raw: unknown, top: number): SettingsRow[] {
  if (!Array.isArray(raw)) throw new Error('settings snapshot envelope');
  const ids = new Set<string>();
  return raw.map(rawRow => {
    const r = object(rawRow);
    if (Object.keys(r).sort().join(',') !== 'deleted,id,revision,settings') throw new Error('invalid fields');
    uuid(r.id);
    if (typeof r.revision !== 'number' || !Number.isSafeInteger(r.revision) || r.revision < 0 || r.revision > top
        || typeof r.deleted !== 'boolean' || ids.has(r.id)) throw new Error('invalid settings record');
    ids.add(r.id);
    if (r.deleted) {
      if (r.settings !== null) throw new Error('invalid settings tombstone');
      return {id:r.id, revision:r.revision, deleted:true, settings:null};
    }
    const settings = decodeAppSettings(r.settings, false);
    if (settings.id !== r.id) throw new Error('mismatched settings id');
    return {id:r.id, revision:r.revision, deleted:false, settings};
  });
}

/** Confirmed settings with pending (and not rejected) operations applied; null when nothing was ever chosen. */
export function settingsProjection(rows: readonly SettingsRow[], outbox: readonly SettingsOutgoing[]): AppSettings | null {
  let visible = rows.find(row => row.id === SETTINGS_ID)?.settings ?? null;
  for (const {operation, status} of outbox) {
    if (status === 'rejected' || operation.rowId !== SETTINGS_ID) continue;
    visible = operation.kind === 'put' ? operation.fields : null;
  }
  return visible;
}

export function settingsPut(settings: AppSettings): SettingsOutgoing {
  return {table:'settings', status:'pending', operation:{table:'settings', kind:'put', id:crypto.randomUUID(), rowId:settings.id, fields:settings}};
}
