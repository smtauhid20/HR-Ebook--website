// Password hashing with scrypt (Node built-in; memory-hard). Server-only (not Edge).
import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";

const N = 16384, r = 8, p = 1, KEYLEN = 64;

const derive = (pw: string, salt: Buffer, n = N) =>
  new Promise<Buffer>((res, rej) =>
    scrypt(pw, salt, KEYLEN, { N: n, r, p, maxmem: 128 * n * r * 2 }, (e, k) => (e ? rej(e) : res(k))));

export async function hashPassword(pw: string): Promise<string> {
  if (pw.length < 10) throw new Error("Password must be at least 10 characters");
  const salt = randomBytes(16);
  const key = await derive(pw, salt);
  return `scrypt$${N}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  try {
    const [alg, n, s, k] = stored.split("$");
    if (alg !== "scrypt") return false;
    const key = await derive(pw, Buffer.from(s, "base64"), Number(n));
    const exp = Buffer.from(k, "base64");
    return key.length === exp.length && timingSafeEqual(key, exp);
  } catch {
    return false;
  }
}
