import { randomInt } from "crypto";

// Helpers for team accounts (Équipe & accès).

// Flash cookie that carries a freshly issued temporary password to the next page view only.
export const TEMP_PW_COOKIE = "tg_temp_pw";

// "Fatima-Ezzahra BENCHIKH" → "fatima-ezzahra.benchikh": everything before the last word is the
// first name, the last word the family name — the identifiant convention the agency uses.
export function usernameFromName(name: string): string {
  const clean = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  const last = clean[clean.length - 1];
  return `${clean.slice(0, -1).join("-")}.${last}`;
}

export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{1,39}$/;

// Readable temporary password: no 0/O/1/l/I lookalikes, so it can be read out over the phone.
// crypto.randomInt, not Math.random — this is a credential.
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function generateTempPassword(length = 12): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return `${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8)}`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] ?? "");
  return (first + last).toUpperCase();
}

// Sign-in times shown in Morocco's time zone whatever the server's (Vercel runs in UTC).
export function fmtDateTime(d: Date | null | undefined, locale: "fr" | "en"): string | null {
  if (!d) return null;
  return d.toLocaleString(locale === "fr" ? "fr-FR" : "en-GB", {
    timeZone: "Africa/Casablanca",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
