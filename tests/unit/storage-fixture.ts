/** Models the app's single IndexedDB envelope, including ordered transactions and aborts. */
export function storageFixture() {
  const local = new Map<string, string>();
  const databases = new Map<string, {stored?:unknown; tail:Promise<void>}>();
  const old = {localStorage:globalThis.localStorage, indexedDB:globalThis.indexedDB};
  const globals = globalThis as unknown as Record<string, unknown>;
  globals.localStorage = {
    getItem: (key:string) => local.get(key) ?? null,
    setItem: (key:string, value:string) => local.set(key, value),
    removeItem: (key:string) => local.delete(key),
  };
  globals.indexedDB = {
    open(name:string) {
      // Only the operations used by StorageClient are needed by this fixture.
      const request: {result?:unknown; onsuccess?:()=>void} = {};
      const disk = databases.get(name) ?? {tail:Promise.resolve()};
      databases.set(name, disk);
      request.result = {
        close() {},
        transaction() {
          let aborted = false, staged: unknown;
          let finish!: () => void;
          const ready = disk.tail;
          disk.tail = new Promise<void>(resolve => { finish = resolve; });
          const tx = {
            oncomplete:undefined as (()=>void)|undefined,
            onabort:undefined as (()=>void)|undefined,
            abort() { aborted = true; },
            objectStore() {
              return {
                get() {
                  const read: {result?:unknown; onsuccess?:()=>void} = {};
                  void ready.then(() => {
                    read.result = structuredClone(disk.stored);
                    read.onsuccess?.();
                    if (aborted) tx.onabort?.();
                    else {
                      if (staged !== undefined) disk.stored = staged;
                      tx.oncomplete?.();
                    }
                    finish();
                  });
                  return read;
                },
                put(value:unknown) { staged = structuredClone(value); },
              };
            },
          };
          return tx;
        },
      };
      queueMicrotask(() => request.onsuccess?.());
      return request;
    },
  };
  return {
    local,
    seed(name:string, stored:unknown) { databases.set(name, {stored:structuredClone(stored), tail:Promise.resolve()}); },
    state(name:string) { return structuredClone(databases.get(name)?.stored); },
    restore() {
      for (const [key,value] of Object.entries(old)) {
        if (value === undefined) delete globals[key];
        else globals[key] = value;
      }
    },
  };
}
