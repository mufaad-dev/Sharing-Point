// No i, l or o: they get misread when someone types a code from another screen.
const LETTERS = "abcdefghjkmnpqrstuvwxyz";

export function makeRoomCode(): string {
  const pick = (n: number) => {
    let out = "";
    while (out.length < n) {
      const [byte] = crypto.getRandomValues(new Uint8Array(1));
      // Skip the uneven tail so every letter is equally likely.
      if (byte < 256 - (256 % LETTERS.length)) out += LETTERS[byte % LETTERS.length];
    }
    return out;
  };
  return `${pick(3)}-${pick(4)}-${pick(3)}`;
}

/** Accepts a full link, a code, or a code typed without dashes. */
export function parseRoomCode(input: string): string | null {
  const last = input.trim().toLowerCase().split(/[?#]/)[0].replace(/\/+$/, "").split("/").pop() ?? "";
  const letters = last.replace(/[\s-]/g, "");
  if (!/^[a-z]{10}$/.test(letters)) return null;
  return `${letters.slice(0, 3)}-${letters.slice(3, 7)}-${letters.slice(7)}`;
}
