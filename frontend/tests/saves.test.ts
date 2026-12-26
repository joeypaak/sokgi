import { expect, test } from 'bun:test';
import { createSaveQueue } from '../src/lib/saves';

test('a failed command is reported once and does not block the following command', async () => {
  const queue = createSaveQueue();
  const calls: string[] = [];
  const first = queue.run(async () => {
    calls.push('toggle');
    throw new Error('failed');
  });
  const next = queue.run(async () => calls.push('delete'));
  await expect(first).rejects.toThrow('failed');
  await next;
  expect(calls).toEqual(['toggle', 'delete']);
});

test('a failed snapshot retries once and reports a persistent error', async () => {
  const queue = createSaveQueue();
  let attempts = 0;
  const errors: unknown[] = [];
  queue.latest('notes', async () => {
    attempts++;
    throw new Error('disk full');
  }, (err) => errors.push(err));
  await queue.idle();
  expect(attempts).toBe(2);
  expect(errors).toHaveLength(1);
});

test('a reload that raced with a local edit reads the saved value again', async () => {
  const queue = createSaveQueue();
  const first = Promise.withResolvers<string>();
  let calls = 0;
  let stored = 'old';
  const read = queue.readCurrent(async () => ++calls === 1 ? first.promise : stored);
  await Promise.resolve();
  await queue.run(async () => { stored = 'new'; });
  first.resolve('old');
  expect(await read).toBe('new');
  expect(calls).toBe(2);
});
