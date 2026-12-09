import { useLiveQuery } from "dexie-react-hooks";
import { repo } from "./data";
import { Cover } from "./ui/Cover";
import { EXAMPLE_TONES } from "./domain/cover";

// Temporary cover gallery; replaced by the real screens in task 5.
export default function App() {
  const items = useLiveQuery(() => repo.listItems(), []);
  return (
    <main style={{ maxWidth: 440, margin: "0 auto", padding: 16 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {items
          ?.filter((i) => !i.parent_id)
          .map((i) => <Cover key={i.id} width={92} labels {...i} />)}
      </div>
      <p className="label section-label">One motif, seven tones</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {EXAMPLE_TONES.map((t) => (
          <Cover key={t} width={50} title="Title" creator="Shirley Jackson" genre="Horror" tone={t} />
        ))}
      </div>
    </main>
  );
}
