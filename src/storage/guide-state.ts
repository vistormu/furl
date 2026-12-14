import type {Receipt} from './codec';
import type {GuideAssetSyncOp, GuideSyncOp} from './sync-codec';
import type {GuideRecord, GuideRow} from './guide-codec';
import type {GuideAsset, GuideAssetRow} from './guide-asset-codec';

export type GuideOutgoing = {
  table:'guides';
  operation:GuideSyncOp;
  status:'pending'|'rejected';
  receipt?:Receipt;
  error?:string;
};

/** Confirmed live guides with pending (and not rejected) operations applied. */
export function guideProjection(rows: readonly GuideRow[], outbox: readonly GuideOutgoing[]): GuideRecord[] {
  const visible = new Map<string, GuideRecord>();
  for (const row of rows) if (row.guide) visible.set(row.id, row.guide);
  for (const {operation, status} of outbox) {
    if (status === 'rejected') continue;
    if (operation.kind === 'put') visible.set(operation.rowId, operation.fields);
    else visible.delete(operation.rowId);
  }
  return [...visible.values()];
}

export function guidePut(guide: GuideRecord): GuideOutgoing {
  return {table:'guides', status:'pending', operation:{table:'guides', kind:'put', id:crypto.randomUUID(), rowId:guide.id, fields:guide}};
}

export function guideDelete(rowId: string): GuideOutgoing {
  return {table:'guides', status:'pending', operation:{table:'guides', kind:'del', id:crypto.randomUUID(), rowId}};
}

export type GuideAssetOutgoing = {
  table:'guide_assets';
  operation:GuideAssetSyncOp;
  status:'pending'|'rejected';
  receipt?:Receipt;
  error?:string;
};

/** Confirmed live guide assets with pending (and not rejected) operations applied. */
export function guideAssetProjection(rows: readonly GuideAssetRow[], outbox: readonly GuideAssetOutgoing[]): GuideAsset[] {
  const visible = new Map<string, GuideAsset>();
  for (const row of rows) if (row.asset) visible.set(row.id, row.asset);
  for (const {operation, status} of outbox) {
    if (status === 'rejected') continue;
    if (operation.kind === 'put') visible.set(operation.rowId, operation.fields);
    else visible.delete(operation.rowId);
  }
  return [...visible.values()];
}

export function guideAssetPut(asset: GuideAsset): GuideAssetOutgoing {
  return {table:'guide_assets', status:'pending', operation:{table:'guide_assets', kind:'put', id:crypto.randomUUID(), rowId:asset.id, fields:asset}};
}

export function guideAssetDelete(rowId: string): GuideAssetOutgoing {
  return {table:'guide_assets', status:'pending', operation:{table:'guide_assets', kind:'del', id:crypto.randomUUID(), rowId}};
}

/** Per visible asset, a version that changes whenever its content can: the confirmed revision, or the pending put's id. */
export function guideAssetVersions(rows: readonly GuideAssetRow[], outbox: readonly GuideAssetOutgoing[]): Map<string, string> {
  const versions = new Map<string, string>();
  for (const row of rows) if (row.asset) versions.set(row.id, `r${row.revision}`);
  for (const {operation, status} of outbox) {
    if (status === 'rejected') continue;
    if (operation.kind === 'put') versions.set(operation.rowId, `p${operation.id}`);
    else versions.delete(operation.rowId);
  }
  return versions;
}
