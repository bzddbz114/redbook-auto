import fs from "node:fs/promises";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { detectBrowserExecutablePath } from "./browser.js";
import { ensureDir, resolveRepoPath } from "./utils.js";

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function slideHtml({ title, bullets }, { index, brand = "RED BOOK" } = {}) {
  const list = (Array.isArray(bullets) ? bullets : [])
    .filter(Boolean)
    .slice(0, 6)
    .map((b) => `<li>${escapeHtml(b)}</li>`)
    .join("");

  const t = escapeHtml(title || "");
  const pageNo = String(index + 1).padStart(2, "0");
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    :root{
      --w: 1080px;
      --h: 1440px;
      --bg1: #fff7f7;
      --bg2: #fff;
      --ink: #111;
      --muted: rgba(0,0,0,.55);
      --accent: #ff2442;
    }
    *{ box-sizing:border-box; }
    html,body{ margin:0; padding:0; background:#000; }
    .card{
      width: var(--w);
      height: var(--h);
      padding: 92px 86px 76px 86px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft Yahei", Arial, sans-serif;
      background: radial-gradient(1200px 800px at 20% 10%, var(--bg1), var(--bg2));
      position: relative;
      overflow: hidden;
    }
    .bar{
      position:absolute;
      top:0; left:0; right:0;
      height: 18px;
      background: linear-gradient(90deg, var(--accent), rgba(255,36,66,.2));
    }
    .badge{
      display:inline-flex;
      align-items:center;
      gap:10px;
      padding: 10px 16px;
      border-radius: 999px;
      background: rgba(255,36,66,.08);
      color: var(--accent);
      font-weight: 700;
      letter-spacing: .2px;
      font-size: 28px;
    }
    h1{
      margin: 28px 0 0 0;
      font-size: 74px;
      line-height: 1.08;
      color: var(--ink);
      letter-spacing: -0.4px;
    }
    ul{
      margin: 44px 0 0 0;
      padding: 0 0 0 28px;
      font-size: 44px;
      line-height: 1.35;
      color: var(--ink);
    }
    li{ margin: 18px 0; }
    .footer{
      position:absolute;
      left: 86px;
      right: 86px;
      bottom: 56px;
      display:flex;
      align-items:center;
      justify-content:space-between;
      color: var(--muted);
      font-size: 26px;
    }
    .dot{
      width: 10px;
      height: 10px;
      border-radius: 999px;
      background: var(--accent);
      display:inline-block;
      margin-right: 10px;
      transform: translateY(-1px);
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="bar"></div>
    <div class="badge"><span class="dot"></span>${escapeHtml(brand)}</div>
    <h1>${t}</h1>
    <ul>${list}</ul>
    <div class="footer">
      <div>${escapeHtml(brand)}</div>
      <div>${pageNo}</div>
    </div>
  </div>
</body>
</html>`;
}

export async function renderSlidesToPng(content, { outDir, brand } = {}) {
  const slides = Array.isArray(content?.slides) ? content.slides : [];
  if (!slides.length) throw new Error("没有可渲染的 slides。");

  const outputDir = outDir ? path.resolve(outDir) : resolveRepoPath("out");
  await ensureDir(outputDir);

  const executablePath = await detectBrowserExecutablePath();
  if (!executablePath) {
    throw new Error("未找到可用的本地浏览器（Edge/Chrome）。可通过环境变量 BROWSER_EXECUTABLE_PATH 指定。");
  }

  const browser = await puppeteer.launch({
    headless: "new",
    executablePath,
    defaultViewport: { width: 1080, height: 1440, deviceScaleFactor: 2 }
  });
  try {
    const page = await browser.newPage();

    const imagesDir = path.join(outputDir, "images");
    await ensureDir(imagesDir);

    const imagePaths = [];
    for (let i = 0; i < slides.length; i += 1) {
      const html = slideHtml(slides[i], { index: i, brand });
      await page.setContent(html, { waitUntil: "load" });
      const fileName = `${String(i + 1).padStart(2, "0")}.png`;
      const filePath = path.join(imagesDir, fileName);
      await page.screenshot({ path: filePath, type: "png" });
      imagePaths.push(filePath);
    }

    await fs.writeFile(path.join(outputDir, "content.json"), JSON.stringify(content, null, 2), "utf8");
    return { outputDir, imagesDir, imagePaths };
  } finally {
    await browser.close();
  }
}
