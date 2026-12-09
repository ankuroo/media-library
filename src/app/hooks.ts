// Live data for screens. Every read goes through the Repository; Dexie's
// useLiveQuery re-runs it whenever the underlying tables change.
import { useLiveQuery } from "dexie-react-hooks";
import { repo } from "../data";

export const useAllItems = () => useLiveQuery(() => repo.listItems(), []);
export const useItem = (id: string | undefined) =>
  useLiveQuery(async () => (id ? ((await repo.getItem(id)) ?? null) : null), [id]);
export const useContents = (id: string | undefined) =>
  useLiveQuery(async () => (id ? repo.listItems({ parent_id: id }) : []), [id]);
export const useQueue = () => useLiveQuery(() => repo.getQueue(), []);
export const useReflections = (id: string | undefined) =>
  useLiveQuery(async () => (id ? repo.listReflections(id) : []), [id]);
export const useHighlights = (id: string | undefined) =>
  useLiveQuery(async () => (id ? repo.listHighlights(id) : []), [id]);
export const useSettings = () => useLiveQuery(() => repo.getSettings(), []);
export const useAllReflections = () => useLiveQuery(() => repo.listReflections(), []);
export const useReadingDays = () => useLiveQuery(() => repo.listReadingDays(), []);
