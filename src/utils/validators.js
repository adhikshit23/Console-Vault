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

export const minimumAge = 13;
export const ageRequirement = `You must be at least ${minimumAge} years old to create an account.`;

// Use the store's calendar day, including birthdays near the leap-day boundary.
export function birthDateBounds(now = new Date()) {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
  }).format(now);
  const [year, month, day] = today.split("-").map(Number);
  function anniversary(years, offset) {
    const y = year - years;
    const last = new Date(Date.UTC(y, month, 0)).getUTCDate();
    return new Date(Date.UTC(y, month - 1, Math.min(day, last) + offset))
      .toISOString()
      .slice(0, 10);
  }
  return { min: anniversary(126, 1), max: anniversary(minimumAge, 0) };
}

export function validBirthDate(dob, now) {
  if (typeof dob !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return false;
  const date = new Date(dob);
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== dob
  )
    return false;
  const { min, max } = birthDateBounds(now);
  return dob >= min && dob <= max;
}
