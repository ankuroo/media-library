import { LookupError, type Fetcher } from "./types";

/** GET JSON. Returns null on 404; throws LookupError("unreachable") on network or server errors. */
export async function getJson<T>(fetcher: Fetcher, url: string, signal?: AbortSignal): Promise<T | null> {
  let res: Response;
  try {
    res = await fetcher(url, { signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new LookupError("unreachable");
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new LookupError("unreachable");
  try {
    return (await res.json()) as T;
  } catch {
    throw new LookupError("unreachable");
  }
}

export function joinAuthors(names: string[] | undefined): string {
  const n = [...new Set((names ?? []).map((s) => s.trim()).filter(Boolean))].slice(0, 3);
  if (n.length <= 1) return n[0] ?? "";
  if (n.length === 2) return `${n[0]} and ${n[1]}`;
  return `${n[0]}, ${n[1]} and ${n[2]}`;
}
