import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const COST = { N: 2 ** 16, r: 8, p: 1 };

/** @param {string} password */
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password.normalize("NFKC"), salt, 32, { ...COST, maxmem: 256 * COST.N * COST.r });
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64"), key.toString("base64")].join("$");
}

/**
 * @param {string} password
 * @param {string} stored
 */
export async function checkPassword(password, stored) {
  const [kind, N, r, p, salt, key] = stored.split("$");
  if (kind !== "scrypt" || !key) return false;
  const expected = Buffer.from(key, "base64");
  const options = { N: Number(N), r: Number(r), p: Number(p), maxmem: 256 * Number(N) * Number(r) };
  const actual = await derive(password.normalize("NFKC"), Buffer.from(salt, "base64"), expected.length, options);
  return timingSafeEqual(actual, expected);
}
