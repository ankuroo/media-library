import { DexieRepository } from "./dexieRepository";
import type { Repository } from "./repository";

/** The app's single repository. Phase 6 swaps or wraps this with a Supabase adapter. */
export const repo: Repository = new DexieRepository();

export type { Repository } from "./repository";
export * from "./types";
