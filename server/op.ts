import {uuid} from '../src/storage/codec';
import {SYNC_TABLES, type SyncTable} from '../src/storage/sync-codec';
import {Store} from './store';

const usage = 'usage: furl op [--db <path>] list [records|workspaces|guides|guide_assets|settings] | get <table> <id> | put <table> <id> <json|-> | del <table> <id>';

export async function runOp(args: string[]) {
  let db = process.env.FURL_DB ?? '/data/furl.db';
  // Only consume --db in argument positions outside the put payload.
  const flag = args[0] === '--db' ? 0 : args.at(-2) === '--db' ? args.length - 2 : -1;
  if (flag >= 0) {
    if (!args[flag + 1]) throw new Error(usage);
    db = args[flag + 1]!;
    args.splice(flag, 2);
  }
  const [command, table, rowId, json] = args;
  if (table !== undefined && !SYNC_TABLES.includes(table as SyncTable)) throw new Error(usage);
  if (command === 'list') {
    if (args.length > 2) throw new Error(usage);
  } else {
    if (!table || (command === 'put' ? args.length !== 4 : !['get', 'del'].includes(command ?? '') || args.length !== 3))
      throw new Error(usage);
    uuid(rowId);
  }
  const fields: unknown = command === 'put' ? JSON.parse(json === '-' ? await Bun.stdin.text() : json!) : undefined;
  const store = new Store(db);
  try {
    if (command === 'list') return store.list(table as SyncTable | undefined);
    if (command === 'get') {
      const [row] = store.list(table as SyncTable, rowId);
      if (!row) throw new Error('row not found');
      return row;
    }
    const id = crypto.randomUUID();
    const op = {
      id, rowId, table, kind:command,
      ...(command === 'put' ? {fields} : {}),
      ...(table === 'records' ? {deviceId:crypto.randomUUID()} : {}),
    };
    const result = store.sync({since:0, ops:[op]});
    if (result.rejected.length) throw new Error(result.rejected[0]!.reason);
    return {rev:result.rev, change:result.changes.find(row => row.table === table && row.id === rowId) ?? null};
  } finally {
    store.close();
  }
}
