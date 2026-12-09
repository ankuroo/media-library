import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "./Icon";
import { useOnline } from "./useOnline";

export function SyncPill() {
  const online = useOnline();
  // Phase 1 is local-first: there is nothing to sync, so this shows connection only.
  return (
    <span className={`sync${online ? "" : " sync--off"}`} role="status">
      <b aria-hidden="true" />
      {online ? "Online" : "Offline"}
    </span>
  );
}

export function BackButton() {
  const nav = useNavigate();
  return (
    <button
      type="button"
      className="btn btn--icon"
      aria-label="Back"
      onClick={() => (window.history.state?.idx > 0 ? nav(-1) : nav("/"))}
    >
      <Icon name="back" />
    </button>
  );
}

export function TopBar({ left, right }: { left?: ReactNode; right?: ReactNode }) {
  return (
    <div className="topbar">
      <div className="topbar__side">{left}</div>
      <SyncPill />
      <div className="topbar__side topbar__side--end">{right}</div>
    </div>
  );
}
