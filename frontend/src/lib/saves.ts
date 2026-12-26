/** Go can handle two calls in either order. Send edits in the order they
 * were made, and keep accepting edits after a failed save. */
export function createSaveQueue() {
  let tail: Promise<void> = Promise.resolve();
  let pending: { key: string; write: () => Promise<void> } | null = null;

  function run<T>(write: () => Promise<T>): Promise<T> {
    pending = null;
    const result = tail.then(write);
    tail = result.then(() => {}, () => {});
    return result;
  }

  // Only for complete snapshots, such as notes. Replace consecutive edits
  // waiting their turn, never a write already sent or a toggle/delete.
  function latest(key: string, write: () => Promise<void>, onError: (err: unknown) => void) {
    if (pending?.key === key) {
      pending.write = write;
      return;
    }
    const job = { key, write };
    void run(async () => {
      if (pending === job) pending = null;
      try {
        await job.write();
      } catch {
        // Retrying the same snapshot is safe even if only the reply was lost.
        if (pending?.key !== key) await job.write();
      }
    }).catch(onError);
    pending = job;
  }

  // An external change can trigger a reload while a local edit is being
  // saved. Discard any read that straddled a newer edit.
  async function readCurrent<T>(read: () => Promise<T>): Promise<T> {
    for (;;) {
      const before = tail;
      await before;
      if (before !== tail) continue;
      const data = await read();
      if (before === tail) return data;
    }
  }

  return { run, latest, readCurrent, idle: () => tail };
}

// Outlives individual panels and sessions. Closing a sidebar or switching
// sessions cannot cancel a queued write. Long-running model jobs stay outside.
export const saves = createSaveQueue();
