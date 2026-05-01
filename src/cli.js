import fs from "node:fs/promises";
import path from "node:path";
import { generateRedbookContent } from "./generate.js";
import { renderSlidesToPng } from "./renderSlides.js";
import { publishToXiaohongshu } from "./publish/xiaohongshu.js";
import { ensureDir, nowId, normalizeTags, resolveRepoPath } from "./utils.js";

function parseArgs(argv) {
  const out = { _: [] };
  const booleanFlags = new Set(["dry-run", "dryRun", "publish", "headless", "help", "h"]);
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) {
      out._.push(a);
      continue;
    }
    const [k, v] = a.includes("=") ? a.split(/=(.*)/s) : [a, null];
    const key = k.slice(2);
    if (v !== null) {
      out[key] = v;
      continue;
    }
    if (booleanFlags.has(key)) {
      out[key] = true;
      continue;
    }
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      out[key] = next;
      i += 1;
    } else {
      out[key] = true;
    }
  }
  return out;
}

function help() {
  return [
    "用法：",
    "  npm run dry-run -- \"你的提示词\"",
    "  npm run publish -- \"你的提示词\"",
    "",
    "参数：",
    "  --prompt <text>        提示词（也可直接用位置参数）",
    "  --tags <a,b,c>         额外标签（逗号分隔）",
    "  --brand <text>         海报角标文案（默认 RED BOOK）",
    "  --out <dir>            输出目录（默认 out/<id>）",
    "  --dry-run              只生成内容和图片，不发布",
    "  --publish              自动打开网页版并发布（需要先登录）",
    "  --headless             发布时无头模式（不建议）",
    "  --user-data-dir <dir>  浏览器持久会话目录（默认 .user-data/xhs）",
    "",
    "环境变量（可选）：",
    "  OPENAI_API_KEY / OPENAI_BASE_URL / OPENAI_MODEL"
  ].join("\n");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.h) {
    process.stdout.write(`${help()}\n`);
    process.exit(0);
  }

  const prompt = String(args.prompt ?? args._.join(" ")).trim();
  if (!prompt) {
    process.stderr.write(`${help()}\n`);
    process.exit(1);
  }

  const extraTags = normalizeTags(args.tags ?? "");
  const id = nowId();
  const outDir = path.resolve(args.out ?? resolveRepoPath("out", id));
  await ensureDir(outDir);

  const content = await generateRedbookContent(prompt, { extraTags });
  await fs.writeFile(path.join(outDir, "prompt.txt"), `${prompt}\n`, "utf8");

  const brand = String(args.brand ?? "RED BOOK");
  const rendered = await renderSlidesToPng(content, { outDir, brand });

  process.stdout.write(`输出目录：${rendered.outputDir}\n`);
  process.stdout.write(`图片数量：${rendered.imagePaths.length}\n`);
  process.stdout.write(`标题：${content.title}\n\n`);
  process.stdout.write(`${content.body}\n\n`);

  const wantPublish = Boolean(args.publish) && !Boolean(args["dry-run"]) && !Boolean(args.dryRun);
  const wantDryRun = Boolean(args["dry-run"]) || Boolean(args.dryRun) || !wantPublish;

  if (wantDryRun) {
    process.stdout.write("模式：dry-run（未发布）\n");
    return;
  }

  const userDataDir = args["user-data-dir"] ?? args.userDataDir ?? resolveRepoPath(".user-data", "xhs");
  const headless = Boolean(args.headless);
  const res = await publishToXiaohongshu(
    { title: content.title, body: content.body, imagePaths: rendered.imagePaths.slice(0, 16) },
    { headless, userDataDir }
  );
  process.stdout.write(`发布结果：${res.ok ? "ok" : "failed"}\n`);
  if (res.currentUrl) process.stdout.write(`页面：${res.currentUrl}\n`);
}

main().catch((err) => {
  process.stderr.write(`${err?.stack || err}\n`);
  process.exit(1);
});
