import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export function nowId() {
  const d = new Date();
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const rand = crypto.randomBytes(3).toString("hex");
  return `${yyyy}${mm}${dd}-${hh}${mi}${ss}-${rand}`;
}

export async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

export function resolveRepoPath(...parts) {
  return path.resolve(process.cwd(), ...parts);
}

export function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function compactLines(text) {
  return String(text ?? "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trimEnd())
    .join("\n")
    .trim();
}

export function normalizeTags(tags) {
  const list = Array.isArray(tags) ? tags : String(tags ?? "").split(/[，,]/g);
  const cleaned = list
    .map((t) => String(t).trim())
    .filter(Boolean)
    .map((t) => t.replace(/^#/, ""))
    .filter((t) => /^[^#\s]{1,20}$/u.test(t));
  return Array.from(new Set(cleaned)).slice(0, 8);
}

export function wrapHashtags(tags) {
  const t = normalizeTags(tags);
  if (!t.length) return "";
  return t.map((x) => `#${x}`).join(" ");
}

