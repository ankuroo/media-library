import type { Item } from "../data/types";
import { BackButton, TopBar } from "../ui/TopBar";

// Filled in by task 7.
export function CollectionScreen({ item }: { item: Item; contents: Item[] }) {
  return (
    <main className="screen">
      <TopBar left={<BackButton />} />
      <h1 className="h1">{item.title}</h1>
    </main>
  );
}
