import { createHash, randomBytes, argon2, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(argon2);
export const token = () => randomBytes(32).toString("base64url");
export const digest = (value) =>
  createHash("sha256").update(value).digest("base64url");
export function requireThat(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export function clean(value, label, max, min = 1) {
  requireThat(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.length <= max,
    "Enter a valid " + label + " (" + min + "–" + max + " characters).",
  );
  return value.trim();
}
async function key(password, salt) {
  return derive("argon2id", {
    message: Buffer.from(password),
    nonce: Buffer.from(salt, "base64url"),
    parallelism: 1,
    memory: 32768,
    passes: 3,
    tagLength: 32,
  });
}
export async function hash(password) {
  const salt = token();
  return [
    "argon2id-v1",
    salt,
    (await key(password, salt)).toString("base64url"),
  ].join("$");
}
export async function correct(password, stored) {
  requireThat(
    typeof password === "string" &&
      password.length > 0 &&
      password.length <= 128,
    "Enter your password.",
  );
  const [, salt, expected] = stored?.split("$") || [];
  const result = await key(password, salt || token());
  return (
    Boolean(expected) &&
    timingSafeEqual(result, Buffer.from(expected, "base64url"))
  );
}
export function cookie(name, value, ttl, secure) {
  return (
    (secure ? "__Host-" : "") +
    name +
    "=" +
    value +
    "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
    ttl +
    (secure ? "; Secure" : "")
  );
}
export function readCookie(req, name, secure) {
  const prefix = (secure ? "__Host-" : "") + name + "=";
  return (
    (req.headers.cookie || "")
      .split(/;\s*/)
      .find((v) => v.startsWith(prefix))
      ?.slice(prefix.length) || ""
  );
}
