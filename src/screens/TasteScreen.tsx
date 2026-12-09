import { TopBar } from "../ui/TopBar";

/** The Taste screen (profile and reading calendar) is built in a later phase. */
export function TasteScreen() {
  return (
    <main className="screen">
      <TopBar />
      <div className="page-head">
        <h1 className="h1">Taste</h1>
      </div>
      <div className="card empty">
        <div className="h2" style={{ fontSize: 20 }}>
          Not yet
        </div>
        <p className="note" style={{ marginTop: 6 }}>
          Your taste profile and reading calendar arrive in a later update. Ratings and reflections you add now will feed them.
        </p>
      </div>
    </main>
  );
}
