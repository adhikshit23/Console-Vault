export const validEmail = (value) =>
  typeof value === "string" &&
  value.length <= 254 &&
  /^[a-z0-9.!#$%&'*+/=?^_{}|~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value);
export const passwordHint =
  "Use 12–128 characters with at least one letter and one number.";
export function passwordIssue(value) {
  return typeof value === "string" &&
    value.trim().length >= 12 &&
    value.length <= 128 &&
    /\p{L}/u.test(value) &&
    /\p{N}/u.test(value)
    ? ""
    : passwordHint;
}
