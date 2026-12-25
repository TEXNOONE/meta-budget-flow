/** Reads every row: the API returns at most 1000 per request. The query must have a stable order. */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) return out;
  }
}
/** Rows of a finished query; a failed one must never look like an empty result. */
export function rowsOf<T>(r: { data: T[] | null; error: { message: string } | null }): T[] {
  if (r.error) throw r.error;
  return r.data ?? [];
}
