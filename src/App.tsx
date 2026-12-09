import { Segmented } from "./ui/Segmented";
import { useAppearance } from "./theme/useAppearance";
import { useLiveQuery } from "dexie-react-hooks";
import { repo } from "./data";

// Temporary token preview; replaced by the real screens in task 5.
export default function App() {
  const [a, set] = useAppearance();
  const items = useLiveQuery(() => repo.listItems(), []);
  return (
    <main style={{ maxWidth: 440, margin: "0 auto", padding: 16 }} className="stack">
      <h1 className="h1">Library</h1>
      <p className="meta">{items?.filter((i) => !i.parent_id).length ?? 0} books in IndexedDB</p>
      <div className="group">
        <div className="row">
          <span className="row__main title">Theme</span>
          <Segmented
            label="Theme"
            value={a.theme}
            onChange={(theme) => set({ theme })}
            options={[
              { value: "light", label: "Light" },
              { value: "system", label: "System" },
              { value: "dark", label: "Dark" },
            ]}
          />
        </div>
        <div className="row">
          <span className="row__main title">Dark style</span>
          <Segmented
            label="Dark style"
            value={a.dark_style}
            onChange={(dark_style) => set({ dark_style })}
            options={[
              { value: "slate", label: "Slate" },
              { value: "oled", label: "True black" },
            ]}
          />
        </div>
      </div>
      <div className="card">
        <div className="h2">Wool</div>
        <div className="meta">Hugh Howey</div>
        <div className="pills" style={{ marginTop: 8 }}>
          <span className="pill pill--owned">Owned</span>
          <span className="pill pill--in_progress">In progress</span>
        </div>
        <p className="prose" style={{ marginTop: 10 }}>
          Next in the series you finished last month.
        </p>
      </div>
      <div className="pills">
        <span className="pill pill--wishlist">Wishlist</span>
        <span className="pill pill--owned">Owned</span>
        <span className="pill pill--in_progress">In progress</span>
        <span className="pill pill--finished">Finished</span>
        <span className="pill pill--dropped">Dropped</span>
        <span className="pill pill--unread">Unread</span>
        <span className="pill pill--inbox">Inbox</span>
      </div>
      <div style={{ display: "flex", gap: 12 }}>
        <button className="btn">Add to queue</button>
        <button className="btn btn--primary">Mark as finished</button>
      </div>
    </main>
  );
}
