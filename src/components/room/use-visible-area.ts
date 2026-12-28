"use client";

import { useLayoutEffect } from "react";

/**
 * Keeps the room inside the part of the screen that can be seen while a phone's keyboard is open.
 *
 * Android makes the page shorter. An iPhone doesn't: it lays the keyboard over the page and slides
 * the whole page up to show the text box. So this measures what is left to see and passes it to the
 * stylesheet as --visible-height and --visible-top, puts a page that slid back in its place, and
 * lets a finger scroll the lists inside the room but never the page around them.
 */
export function useVisibleArea() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const view = window.visualViewport;
    if (!view) return; // Then the room is simply as high as the window.

    const fit = () => {
      if (view.scale > 1.01) return; // Zoomed in with two fingers. That isn't a keyboard.
      if (window.scrollY) window.scrollTo(0, 0);
      root.style.setProperty("--visible-height", `${view.height}px`);
      root.style.setProperty("--visible-top", `${view.offsetTop}px`);
    };
    const resized = () => {
      fit();
      // The name field sits in a scrolling panel, which has just become shorter.
      const active = document.activeElement;
      if (active?.closest("dialog")) active.scrollIntoView({ block: "center" });
    };
    // An iPhone can report the old size for a moment after the keyboard has gone.
    let later: ReturnType<typeof setTimeout>;
    const left = () => {
      clearTimeout(later);
      later = setTimeout(fit, 600);
    };

    fit();
    view.addEventListener("resize", resized);
    view.addEventListener("scroll", fit);
    window.addEventListener("scroll", fit);
    document.addEventListener("focusout", left);
    document.addEventListener("touchmove", holdPage, { passive: false });
    root.style.overflow = "hidden";
    root.style.overscrollBehavior = "none";
    return () => {
      clearTimeout(later);
      view.removeEventListener("resize", resized);
      view.removeEventListener("scroll", fit);
      window.removeEventListener("scroll", fit);
      document.removeEventListener("focusout", left);
      document.removeEventListener("touchmove", holdPage);
      for (const name of ["--visible-height", "--visible-top", "overflow", "overscroll-behavior"]) root.style.removeProperty(name);
    };
  }, []);
}

/** Stops a drag that starts on something that can't scroll, because the page would move instead. */
function holdPage(event: TouchEvent) {
  if (event.touches.length > 1 || !event.cancelable) return;
  for (let el = event.target as Element | null; el; el = el.parentElement) {
    if (el instanceof HTMLInputElement && el.type === "range") return; // The position in a voice message.
    if (el === document.body) break;
    const { overflowX, overflowY } = getComputedStyle(el);
    if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(overflowY)) return;
    if (el.scrollWidth > el.clientWidth && /auto|scroll/.test(overflowX)) return;
  }
  event.preventDefault();
}
