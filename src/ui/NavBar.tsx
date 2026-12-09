import { NavLink } from "react-router-dom";
import { Icon, type IconName } from "./Icon";

function Tab({ to, icon, label }: { to: string; icon: IconName; label: string }) {
  return (
    <NavLink to={to} end={to === "/"} className={({ isActive }) => `nav__tab${isActive ? " is-active" : ""}`}>
      <Icon name={icon} />
      <span>{label}</span>
    </NavLink>
  );
}

export function NavBar({ onAdd }: { onAdd: () => void }) {
  return (
    <nav className="nav" aria-label="Main">
      <Tab to="/" icon="book" label="Library" />
      <Tab to="/queue" icon="queue" label="Queue" />
      <button type="button" className="nav__scan" aria-label="Add a book" onClick={onAdd}>
        <Icon name="scan" size={26} />
      </button>
      <Tab to="/taste" icon="leaf" label="Taste" />
      <Tab to="/settings" icon="sliders" label="Settings" />
    </nav>
  );
}
