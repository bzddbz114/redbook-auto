import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { generateRedbookContent } from "./generate.js";
import { renderSlidesToPng } from "./renderSlides.js";
import { nowId, normalizeTags, resolveRepoPath } from "./utils.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(body);
}

function sendText(res, status, text, contentType = "text/plain; charset=utf-8") {
  res.writeHead(status, { "content-type": contentType, "cache-control": "no-store" });
  res.end(text);
}

async function readBody(req, limitBytes = 2 * 1024 * 1024) {
  return await new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limitBytes) {
        reject(new Error("请求体过大"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function guessType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".html") return "text/html; charset=utf-8";
  if (ext === ".css") return "text/css; charset=utf-8";
  if (ext === ".js") return "application/javascript; charset=utf-8";
  if (ext === ".png") return "image/png";
  if (ext === ".json") return "application/json; charset=utf-8";
  if (ext === ".txt") return "text/plain; charset=utf-8";
  return "application/octet-stream";
}

function safeJoin(baseDir, requestPath) {
  const clean = requestPath.replace(/\\/g, "/");
  const p = path.resolve(baseDir, `.${clean}`);
  const base = path.resolve(baseDir);
  if (!p.startsWith(base)) return null;
  return p;
}

async function handleStatic(res, baseDir, urlPath, fallbackFile) {
  const fp = safeJoin(baseDir, urlPath === "/" ? `/${fallbackFile}` : urlPath);
  if (!fp) return sendText(res, 403, "Forbidden");
  try {
    const data = await fs.readFile(fp);
    res.writeHead(200, { "content-type": guessType(fp), "cache-control": "no-store" });
    res.end(data);
  } catch {
    sendText(res, 404, "Not Found");
  }
}

async function handleGenerate(req, res) {
  const raw = await readBody(req);
  let payload;
  try {
    payload = JSON.parse(raw.toString("utf8"));
  } catch {
    return sendJson(res, 400, { error: "JSON 解析失败" });
  }

  const prompt = String(payload?.prompt ?? "").trim();
  if (!prompt) return sendJson(res, 400, { error: "prompt 不能为空" });

  const extraTags = normalizeTags(payload?.tags ?? "");
  const brand = String(payload?.brand ?? "RED BOOK").trim() || "RED BOOK";

  const id = nowId();
  const outDir = resolveRepoPath("out-web", id);
  const content = await generateRedbookContent(prompt, { extraTags });
  const rendered = await renderSlidesToPng(content, { outDir, brand });

  const base = `/out-web/${encodeURIComponent(id)}`;
  const images = rendered.imagePaths.map((p) => {
    const rel = path.relative(rendered.outputDir, p).split(path.sep).join("/");
    return `${base}/${rel}`;
  });

  const provider = process.env.DASHSCOPE_API_KEY ? "qwen" : process.env.OPENAI_API_KEY ? "openai" : "template";
  const model = process.env.DASHSCOPE_API_KEY
    ? process.env.DASHSCOPE_MODEL || "qwen3.6-plus"
    : process.env.OPENAI_API_KEY
      ? process.env.OPENAI_MODEL || "gpt-4.1-mini"
      : "template";

  return sendJson(res, 200, {
    id,
    content,
    images,
    outputDir: rendered.outputDir,
    llm: { provider, model }
  });
}

const publicDir = path.resolve(__dirname, "..", "public");
const outBaseDir = resolveRepoPath("out-web");

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

  if (req.method === "GET" && (url.pathname === "/" || url.pathname.startsWith("/assets") || url.pathname.endsWith(".css") || url.pathname.endsWith(".js"))) {
    return handleStatic(res, publicDir, url.pathname, "index.html");
  }

  if (req.method === "POST" && url.pathname === "/api/generate") {
    try {
      return await handleGenerate(req, res);
    } catch (e) {
      return sendJson(res, 500, { error: String(e?.message || e) });
    }
  }

  if (req.method === "GET" && url.pathname.startsWith("/out-web/")) {
    return handleStatic(res, outBaseDir, url.pathname.replace(/^\/out-web/u, ""), "index.html");
  }

  return sendText(res, 404, "Not Found");
});

const preferredPort = Number(process.env.PORT || 3000);
const host = "127.0.0.1";

async function listenWithFallback(startPort, maxTries = 20) {
  for (let i = 0; i < maxTries; i += 1) {
    const port = startPort + i;
    try {
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => {
          server.removeListener("error", reject);
          resolve();
        });
      });
      process.stdout.write(`Web: http://localhost:${port}/\n`);
      return;
    } catch (e) {
      if (e?.code !== "EADDRINUSE") throw e;
      server.removeAllListeners("error");
    }
  }
  throw new Error(`无法监听端口：从 ${startPort} 开始连续 ${maxTries} 个端口都被占用`);
}

listenWithFallback(preferredPort).catch((e) => {
  process.stderr.write(`${e?.stack || e}\n`);
  process.exit(1);
});
