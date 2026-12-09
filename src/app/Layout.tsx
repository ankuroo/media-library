import { useCallback, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { NavBar } from "../ui/NavBar";
import { Sheet } from "../ui/Sheet";
import { AddSheetContext, type AddRequest } from "./addSheet";

const NAV_PATHS = ["/", "/queue", "/taste", "/settings", "/inbox"];

export function Layout() {
  const { pathname } = useLocation();
  const [add, setAdd] = useState<AddRequest | null>(null);
  const openAdd = useCallback((req: AddRequest = {}) => setAdd(req), []);
  const closeAdd = useCallback(() => setAdd(null), []);
  const showNav = NAV_PATHS.includes(pathname);

  return (
    <AddSheetContext.Provider value={openAdd}>
      <div className="app">
        <Outlet />
      </div>
      {showNav && <NavBar onAdd={() => openAdd()} />}
      {add && (
        <Sheet label="Add a book" onClose={closeAdd}>
          <h2 className="h2">Add a book</h2>
          <p className="note" style={{ marginTop: 8 }}>
            Coming in task 9.
          </p>
        </Sheet>
      )}
    </AddSheetContext.Provider>
  );
}
