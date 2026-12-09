/** Digits (and a final X) only. */
export function cleanIsbn(raw: string): string {
  return raw.toUpperCase().replace(/[^0-9X]/g, "");
}

export function isValidIsbn13(s: string): boolean {
  if (!/^97[89]\d{10}$/.test(s)) return false;
  const sum = [...s].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0);
  return sum % 10 === 0;
}

export function isValidIsbn10(s: string): boolean {
  if (!/^\d{9}[\dX]$/.test(s)) return false;
  const sum = [...s].reduce((a, c, i) => a + (c === "X" ? 10 : Number(c)) * (10 - i), 0);
  return sum % 11 === 0;
}

/** Returns the ISBN-13 for a valid ISBN-10 or ISBN-13, otherwise undefined. */
export function toIsbn13(raw: string): string | undefined {
  const s = cleanIsbn(raw);
  if (isValidIsbn13(s)) return s;
  if (!isValidIsbn10(s)) return undefined;
  const body = "978" + s.slice(0, 9);
  const sum = [...body].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0);
  return body + ((10 - (sum % 10)) % 10);
}
