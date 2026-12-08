import type {Receipt} from './codec';
import type {GuideSyncOp} from './sync-codec';
import type {GuideRecord, GuideRow} from './guide-codec';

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
