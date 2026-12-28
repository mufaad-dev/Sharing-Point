"use client";

export interface Draft {
  text: string;
  isCode: boolean;
  language: string;
}

const key = (code: string) => `draft:${code}`;

/** Carries a half-written message over to the next time this page loads. Only this tab can see it. */
export const putDraft = (code: string, draft: Draft) => sessionStorage.setItem(key(code), JSON.stringify(draft));

/** Gives it back once, so nothing written in a room stays behind in the browser. */
export function takeDraft(code: string): Draft | null {
  try {
    const saved = sessionStorage.getItem(key(code));
    sessionStorage.removeItem(key(code));
    return saved && JSON.parse(saved);
  } catch {
    return null;
  }
}
