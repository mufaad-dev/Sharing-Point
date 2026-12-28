"use client";

import { useEffect } from "react";

/** The session ended while the panel was open. Loading the page again brings up the sign-in form. */
export function SignedOut() {
  useEffect(() => location.reload(), []);
  return null;
}
