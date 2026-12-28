"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect } from "react";

/** Phones color their status bar with this. The server only knows the site's default theme, not this visitor's choice. */
function matchStatusBar() {
  const ground = getComputedStyle(document.documentElement).getPropertyValue("--ground").trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", ground);
}

export function ThemeToggle() {
  useEffect(matchStatusBar, []);

  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.theme === "light" ? "dark" : "light";
    root.dataset.theme = next;
    matchStatusBar();
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Storage is blocked: the theme still changes for this visit.
    }
  }
  return (
    <button type="button" className="btn-icon" onClick={toggle} aria-label="Switch between dark and light theme" title="Switch theme">
      <Sun className="size-5 [[data-theme=light]_&]:hidden" aria-hidden />
      <Moon className="hidden size-5 [[data-theme=light]_&]:block" aria-hidden />
    </button>
  );
}
