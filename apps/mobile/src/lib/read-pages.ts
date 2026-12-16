export const pageSize = 1000;
const pagesPerBatch = 4;
export async function readPages<T>(page: (offset: number, count?: 'exact') => PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>): Promise<T[]> {
  const first = await page(0, 'exact');
  if (first.error) throw first.error;
  const rows = first.data ?? [];
  const pages = Math.ceil((first.count ?? rows.length) / pageSize);
  for (let start = 1; start < pages; start += pagesPerBatch) {
    const batch = await Promise.all(Array.from({ length: Math.min(pagesPerBatch, pages - start) }, (_, index) => page((start + index) * pageSize)));
    for (const result of batch) {
      if (result.error) throw result.error;
      rows.push(...(result.data ?? []));
    }
  }
  return rows;
}
