/**
 * Offline Acknowledgment & "Safe / Need Help" Queue.
 * Persists pending receipts in IndexedDB and auto-flushes sequentially when connectivity returns.
 */
const DB_NAME = 'zerosignal-queue';
const DB_VERSION = 1;
const STORE = 'pendingAcks';

function openQueueDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      reject(err);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    req.onblocked = () => reject(new Error('IndexedDB open blocked'));
  });
}

async function withStore(mode, fn) {
  const db = await openQueueDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const VALID_ACK_STATUSES = ['RECEIVED', 'SAFE', 'NEED_HELP'];

const defaultStore = {
  async put(entry) {
    await withStore('readwrite', (s) => s.put(entry));
    return entry;
  },
  async getAll() {
    return (await withStore('readonly', (s) => s.getAll())) ?? [];
  },
  async remove(id) {
    await withStore('readwrite', (s) => s.delete(id));
  },
};

export async function enqueueAck(
  { messageId, receiverId, status = 'SAFE', note = '', createdAt = Date.now() },
  store = defaultStore,
) {
  const normalized = status === 'ACK' ? 'RECEIVED' : status;
  const safeStatus = VALID_ACK_STATUSES.includes(normalized) ? normalized : 'RECEIVED';
  const entry = {
    id: `${messageId || 'general'}-${safeStatus}-${createdAt}-${Math.random().toString(36).slice(2, 6)}`,
    messageId: messageId || 'general',
    receiverId: receiverId || 'local',
    status: safeStatus,
    note: String(note || '').slice(0, 140),
    createdAt,
  };
  await store.put(entry);
  return entry;
}

export async function listPendingAcks(store = defaultStore) {
  const rows = await store.getAll();
  return [...rows].sort((a, b) => a.createdAt - b.createdAt);
}

const activeFlushes = new WeakMap();

/**
 * Flush queued receipts via `sendFn(entry)`. Stops keeping items that succeed;
 * retains failed items for the next reconnect.
 * Uses a single-flight guard per store so overlapping online events do not double-send.
 */
export function flushPendingAcks({ sendFn, store = defaultStore } = {}) {
  const existing = activeFlushes.get(store);
  if (existing) return existing;

  const run = (async () => {
    const pending = await listPendingAcks(store);
    const flushed = [];
    const failed = [];

    for (const item of pending) {
      try {
        await sendFn(item);
        await store.remove(item.id);
        flushed.push(item.id);
      } catch {
        failed.push(item.id);
      }
    }

    return { flushed, failed, remaining: failed.length };
  })().finally(() => {
    activeFlushes.delete(store);
  });

  activeFlushes.set(store, run);
  return run;
}
