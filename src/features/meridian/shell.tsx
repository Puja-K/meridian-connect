import { useState } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Compass,
  Handshake,
  Inbox,
  Grid2X2,
  RotateCcw,
  FlaskConical,
  MapPin,
  MoveUpRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useDemo } from "./context";
import { isActiveIntroduction } from "./types";
export function initials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("");
}
export function MeridianShell() {
  const { attendee, enabled, setEnabled, reset, history } = useDemo();
  const [resetFailed, setResetFailed] = useState(false);
  const resetDemo = () => setResetFailed(!reset());
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const count = history.filter(isActiveIntroduction).length;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link to="/" className="brand" aria-label="Meridian Connect home">
          <span className="brand-symbol">
            <MoveUpRight size={30} strokeWidth={3} />
          </span>
          <span>
            meridian<span className="text-primary">.</span>
          </span>
        </Link>
        <div className="brand-sub">Connect / 2026</div>
        <div className="nav-label">Your conference</div>
        <nav aria-label="Main navigation">
          <Link to="/" className={`nav-link ${pathname === "/" ? "active" : ""}`}>
            <Compass size={18} />
            Discover sponsors
          </Link>
          <Link
            to="/introductions"
            className={`nav-link ${pathname === "/introductions" ? "active" : ""}`}
          >
            <Handshake size={18} />
            My introductions<span className="nav-count">{count}</span>
          </Link>
          <Link to="/directory" className={`nav-link ${pathname === "/directory" ? "active" : ""}`}>
            <Grid2X2 size={18} />
            Sponsor directory
          </Link>
          <Link
            to="/sponsor-inbox"
            className={`nav-link ${pathname === "/sponsor-inbox" ? "active" : ""}`}
          >
            <Inbox size={18} />
            Sponsor Inbox
          </Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-label">
            <span className="demo-dot" />
            Demonstration mode
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed mt-3 mb-5">
            Synthetic data. Real possibilities.
            <br />
            No contact details leave this browser.
          </p>
          <label
            className="flex items-center justify-between gap-2 text-xs mb-5"
            htmlFor="personalization"
          >
            <span>Personalized discovery</span>
            <Switch
              id="personalization"
              checked={enabled}
              onCheckedChange={setEnabled}
              aria-label="Personalized discovery"
            />
          </label>
          <Button
            variant="ghost"
            size="sm"
            onClick={resetDemo}
            className="w-full justify-start text-muted-foreground"
          >
            <RotateCcw />
            Reset demo
          </Button>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="topbar">
          <div>
            <div className="event-name">
              MERIDIAN TECHNOLOGY SUMMIT <span className="text-primary ml-1">2026</span>
            </div>
            <div className="event-meta flex items-center gap-1.5">
              <MapPin size={11} />
              Chicago, Illinois <span className="mx-1">·</span> December 8–10
            </div>
          </div>
          <div className="topbar-right">
            <span className="preview-badge">
              <FlaskConical size={13} />
              Synthetic demo
            </span>
            <span className="avatar" title={attendee.name}>
              {initials(attendee.name)}
            </span>
          </div>
        </header>
        <main className="page-content">
          {resetFailed && (
            <p role="alert" className="notice mb-6">
              Browser storage is unavailable. Demo history could not be reset.
            </p>
          )}
          <Outlet />
        </main>
        <div className="px-5 pb-4 flex flex-wrap items-center justify-center gap-4 text-xs min-[901px]:hidden">
          <label className="flex items-center gap-2">
            Personalized discovery
            <Switch
              checked={enabled}
              onCheckedChange={setEnabled}
              aria-label="Personalized discovery mobile"
            />
          </label>
          <Button variant="ghost" size="sm" onClick={resetDemo}>
            <RotateCcw />
            Reset demo
          </Button>
        </div>
      </div>
    </div>
  );
}
export function PageFooter() {
  return (
    <footer className="page-footer">
      <span>
        © 2026 Meridian Connect <span className="mx-2">·</span> Made for meaningful connections.
      </span>
      <span className="flex items-center gap-1">
        Synthetic demonstration data <ArrowUpRight size={12} />
      </span>
    </footer>
  );
}
