import fs from "node:fs/promises";

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function detectBrowserExecutablePath() {
  const fromEnv = process.env.BROWSER_EXECUTABLE_PATH;
  if (fromEnv && (await exists(fromEnv))) return fromEnv;

  const candidates = [
    "C:\\\\Program Files\\\\Microsoft\\\\Edge\\\\Application\\\\msedge.exe",
    "C:\\\\Program Files (x86)\\\\Microsoft\\\\Edge\\\\Application\\\\msedge.exe",
    "C:\\\\Program Files\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe",
    "C:\\\\Program Files (x86)\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe"
  ];

  for (const p of candidates) {
    if (await exists(p)) return p;
  }
  return null;
}

