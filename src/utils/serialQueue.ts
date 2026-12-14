/**
 * A queue that runs async tasks one after another, in the order they were added. A task that fails
 * rejects only its own promise; the tasks queued after it still run. Used so quick setting changes
 * reach the disk in the order the user made them, and the last one wins.
 */
export function createSerialQueue() {
  let tail: Promise<unknown> = Promise.resolve();

  return function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = tail.then(task);
    tail = run.catch(() => undefined);
    return run;
  };
}
