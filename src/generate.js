import { compactLines, normalizeTags, safeJsonParse, wrapHashtags } from "./utils.js";

function defaultContentFromPrompt(prompt, { extraTags = [] } = {}) {
  const p = compactLines(prompt);
  const firstLine = p.split("\n").find(Boolean) ?? "分享";
  const titleBase = firstLine.length > 24 ? `${firstLine.slice(0, 22)}…` : firstLine;
  const tags = normalizeTags([
    ...extraTags,
    "小红书运营",
    "干货分享",
    "效率工具",
    "内容创作"
  ]);

  const body = compactLines(
    [
      `想做一条关于「${firstLine}」的图文笔记，我把思路整理成了可直接套用的模板：`,
      "",
      "1）先给结论：一句话告诉大家“看完能得到什么”",
      "2）再列清单：3-6 个要点，越具体越好",
      "3）补充细节：方法/步骤/注意事项",
      "4）最后引导：欢迎收藏+评论关键词",
      "",
      "如果你希望我按你的账号定位写得更像你：把目标人群、语气、禁用词发我就行。",
      "",
      wrapHashtags(tags)
    ].filter(Boolean).join("\n")
  );

  const slides = [
    { title: titleBase || "干货分享", bullets: ["开门见山给结论", "适用人群/场景", "看完你能得到什么"] },
    { title: "结构模板", bullets: ["结论先行", "清单化表达", "步骤拆解", "注意事项"] },
    { title: "3 个加分点", bullets: ["数字化：给范围/对比", "场景化：用例子讲清楚", "可执行：给下一步"] },
    { title: "可直接复制", bullets: ["标题：我用___解决了___", "正文：先结论→再清单→再步骤", "结尾：收藏+评论关键词"] }
  ];

  return {
    title: titleBase,
    body,
    tags,
    slides
  };
}

function buildMessages(prompt) {
  const system = [
    "你是一个专业的小红书图文内容策划。",
    "请根据用户提示词，生成可直接发布的小红书图文内容。",
    "只允许输出严格 JSON（不要 markdown，不要多余文字）。",
    "JSON schema：",
    "{",
    '  "title": string,',
    '  "body": string,',
    '  "tags": string[],',
    '  "slides": Array<{ "title": string, "bullets": string[] }>',
    "}",
    "要求：",
    "1. title 8-24 字，偏口语，有情绪但不夸张；",
    "2. body 200-600 字，分段清晰，可读性强；",
    "3. tags 3-8 个，不要带#；",
    "4. slides 4-8 页，适合竖版海报，每页 2-5 行要点。"
  ].join("\n");

  return [
    { role: "system", content: system },
    { role: "user", content: compactLines(prompt) }
  ];
}

function tryExtractJsonObject(text) {
  const s = String(text ?? "").trim();
  if (!s) return null;
  const direct = safeJsonParse(s);
  if (direct) return direct;
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  return safeJsonParse(s.slice(start, end + 1));
}

async function generateWithOpenAi(prompt, { extraTags = [] } = {}) {
  const apiKey = process.env.OPENAI_API_KEY;
  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com").replace(/\/+$/g, "");
  const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";
  const url = `${baseUrl}/v1/chat/completions`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model,
      temperature: 0.7,
      messages: buildMessages(prompt)
    })
  });

  if (!res.ok) {
    const msg = await res.text().catch(() => "");
    throw new Error(`OpenAI 请求失败：${res.status} ${res.statusText} ${msg}`.trim());
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content ?? "";
  const parsed = tryExtractJsonObject(text);
  if (!parsed) throw new Error("OpenAI 返回不是合法 JSON，请调整提示词或模型。");

  const tags = normalizeTags([...(parsed.tags ?? []), ...extraTags]);
  return {
    title: String(parsed.title ?? "").trim(),
    body: compactLines(parsed.body ?? ""),
    tags,
    slides: Array.isArray(parsed.slides) ? parsed.slides : []
  };
}

async function generateWithQwen(prompt, { extraTags = [] } = {}) {
  const apiKey = process.env.DASHSCOPE_API_KEY;
  const baseUrl = (process.env.DASHSCOPE_BASE_URL || "https://dashscope.aliyuncs.com/compatible-mode/v1").replace(
    /\/+$/g,
    ""
  );
  const model = process.env.DASHSCOPE_MODEL || "qwen3.6-plus";
  const url = `${baseUrl}/chat/completions`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model,
      temperature: 0.7,
      messages: buildMessages(prompt)
    })
  });

  if (!res.ok) {
    const msg = await res.text().catch(() => "");
    throw new Error(`Qwen 请求失败：${res.status} ${res.statusText} ${msg}`.trim());
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content ?? "";
  const parsed = tryExtractJsonObject(text);
  if (!parsed) throw new Error("Qwen 返回不是合法 JSON，请调整提示词或模型。");

  const tags = normalizeTags([...(parsed.tags ?? []), ...extraTags]);
  return {
    title: String(parsed.title ?? "").trim(),
    body: compactLines(parsed.body ?? ""),
    tags,
    slides: Array.isArray(parsed.slides) ? parsed.slides : []
  };
}

export async function generateRedbookContent(prompt, { extraTags = [] } = {}) {
  if (process.env.DASHSCOPE_API_KEY) {
    const c = await generateWithQwen(prompt, { extraTags });
    if (c.title && c.body && c.slides?.length) return c;
  }
  if (process.env.OPENAI_API_KEY) {
    const c = await generateWithOpenAi(prompt, { extraTags });
    if (c.title && c.body && c.slides?.length) return c;
  }
  return defaultContentFromPrompt(prompt, { extraTags });
}
