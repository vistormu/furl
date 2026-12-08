// A bounded least-recently-used set of live WebGL views. Browsers drop the oldest context past ~16, so pages with many
// 3D wells keep at most `capacity` live and show the rest as still images. Pure: callers own the actual renderers.

export type LivePool<K> = {
  readonly capacity: number;
  /** Marks `key` live and most recent; returns the keys evicted to stay within capacity, oldest first. */
  acquire(key: K): K[];
  /** Drops `key` without counting it as an eviction (unmount, tab switch). */
  release(key: K): void;
  has(key: K): boolean;
  /** Live keys, least recent first. */
  keys(): K[];
  clear(): void;
};

export function createLivePool<K>(capacity = 4): LivePool<K> {
  if (!Number.isSafeInteger(capacity) || capacity < 1) throw new RangeError('pool capacity must be a positive integer');
  const order = new Set<K>();
  return {
    capacity,
    acquire(key) {
      order.delete(key);
      order.add(key);
      const evicted: K[] = [];
      for (const oldest of order) {
        if (order.size <= capacity) break;
        order.delete(oldest);
        evicted.push(oldest);
      }
      return evicted;
    },
    release: key => void order.delete(key),
    has: key => order.has(key),
    keys: () => [...order],
    clear: () => order.clear(),
  };
}
