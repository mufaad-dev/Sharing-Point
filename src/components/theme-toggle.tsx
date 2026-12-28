"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.theme === "light" ? "dark" : "light";
    root.dataset.theme = next;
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
