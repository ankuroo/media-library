import { useCallback, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { NavBar } from "../ui/NavBar";
import { AddSheet } from "../screens/AddSheet";
import { AddSheetContext, type AddRequest } from "./addSheet";
import { useGameAutoMatch } from "./useGameAutoMatch";
import { usePendingScans } from "./usePendingScans";

const NAV_PATHS = ["/", "/queue", "/taste", "/settings", "/inbox"];

export function Layout() {
  const { pathname, search } = useLocation();
  const [add, setAdd] = useState<AddRequest | null>(null);
  const openAdd = useCallback((req: AddRequest = {}) => setAdd(req), []);
  const closeAdd = useCallback(() => setAdd(null), []);
  const showNav = NAV_PATHS.includes(pathname);
  usePendingScans();
  useGameAutoMatch();

  return (
    <AddSheetContext.Provider value={openAdd}>
      <div className="app">
        <Outlet />
      </div>
      {showNav && <NavBar onAdd={() => openAdd({ kind: pathname === "/" && new URLSearchParams(search).get("type") === "game" ? "game" : "book" })} />}
      {add && <AddSheet initialKind={add.kind} initialDestination={add.destination} initialMode={add.mode} prefill={add.prefill} onClose={closeAdd} />}
    </AddSheetContext.Provider>
  );
}
