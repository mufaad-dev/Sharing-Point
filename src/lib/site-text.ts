import { minutesLabel } from "./format";

/** What the home page says until the admin writes something else. */
export const defaultHeadline = (roomMinutes: number) => `A place to hand things over, open for ${minutesLabel(roomMinutes)}`;
export const DEFAULT_DESCRIPTION =
  "Open a sharing point and send the link to anyone. Swap text, voice messages, code and files in the browser, with no account on either side.";
