import { expect, it } from 'vitest';
import { pageSize, readPages } from '../apps/mobile/src/lib/read-pages';

it('requests one exact count, preserves order, and limits concurrent page reads', async () => {
  const requests: [number, string | undefined][] = [];
  let active = 0;
  let peak = 0;
  const rows = await readPages(async (offset, count) => {
    requests.push([offset, count]);
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    return { data: [offset], count: count ? 5 * pageSize + 1 : null, error: null };
  });
  expect(rows).toEqual([0, 1, 2, 3, 4, 5].map(i => i * pageSize));
  expect(requests.filter(([, count]) => count)).toEqual([[0, 'exact']]);
  expect(peak).toBe(4);
});

it('accepts empty results and rejects any failed page instead of publishing partial history', async () => {
  expect(await readPages(async () => ({ data: null, count: null, error: null }))).toEqual([]);
  for (const failed of [0, pageSize]) {
    await expect(readPages(async offset => ({
      data: offset ? null : [0], count: pageSize + 1, error: offset === failed ? new Error('offline') : null,
    }))).rejects.toThrow('offline');
  }
});
