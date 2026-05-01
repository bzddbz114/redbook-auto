const $ = (id) => document.getElementById(id);
const HISTORY_KEY = "redbook-web-history";

function setStatus(text) {
  $("status").textContent = text || "";
}

function setLoading(isLoading) {
  $("btnGenerate").disabled = isLoading;
  $("btnFillDemo").disabled = isLoading;
  $("clearHistory").disabled = isLoading;
  $("prompt").disabled = isLoading;
  $("tags").disabled = isLoading;
  $("brand").disabled = isLoading;
}

function renderTags(tags) {
  const el = $("tagsView");
  el.innerHTML = "";
  (tags || []).forEach((t) => {
    const d = document.createElement("div");
    d.className = "tag";
    d.textContent = `#${t}`;
    el.appendChild(d);
  });
}

function renderImages(images) {
  const el = $("imgs");
  el.innerHTML = "";
  (images || []).forEach((src) => {
    const card = document.createElement("div");
    card.className = "imgCard";

    const img = document.createElement("img");
    img.src = src;
    img.loading = "lazy";

    const bar = document.createElement("div");
    bar.className = "imgBar";

    const name = document.createElement("div");
    name.className = "imgName";
    name.textContent = src.split("/").slice(-1)[0] || "image";

    const a = document.createElement("a");
    a.className = "link";
    a.href = src;
    a.target = "_blank";
    a.rel = "noreferrer";
    a.textContent = "打开";

    bar.appendChild(name);
    bar.appendChild(a);
    card.appendChild(img);
    card.appendChild(bar);
    el.appendChild(card);
  });
}

async function copyText(text) {
  const t = String(text ?? "");
  if (!t) return false;
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(t);
    return true;
  }
  const ta = document.createElement("textarea");
  ta.value = t;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(ta);
  return ok;
}

function getHistory() {
  try {
    const list = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveHistoryItem(item) {
  const next = [item, ...getHistory().filter((x) => x.id !== item.id)].slice(0, 8);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  renderHistory();
}

function clearHistory() {
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
}

function applyHistoryItem(item) {
  $("prompt").value = item.prompt || "";
  $("tags").value = item.tags || "";
  $("brand").value = item.brand || "RED BOOK";
  setStatus("已填充历史提示词。");
}

function renderHistory() {
  const list = getHistory();
  const empty = $("historyEmpty");
  const wrap = $("historyList");
  wrap.innerHTML = "";

  if (!list.length) {
    empty.classList.remove("hidden");
    wrap.classList.add("hidden");
    return;
  }

  empty.classList.add("hidden");
  wrap.classList.remove("hidden");

  list.forEach((item) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "historyItem";
    row.addEventListener("click", () => applyHistoryItem(item));

    const title = document.createElement("div");
    title.className = "historyTitle";
    title.textContent = item.title || item.prompt || "未命名提示词";

    const meta = document.createElement("div");
    meta.className = "historyMeta";
    meta.textContent = item.prompt || "";

    row.appendChild(title);
    row.appendChild(meta);
    wrap.appendChild(row);
  });
}

async function generate() {
  const prompt = $("prompt").value.trim();
  if (!prompt) {
    setStatus("请先输入提示词。");
    return;
  }

  setLoading(true);
  setStatus("正在生成…");

  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        prompt,
        tags: $("tags").value,
        brand: $("brand").value
      })
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.error || `请求失败：${res.status}`);

    $("resultEmpty").classList.add("hidden");
    $("result").classList.remove("hidden");

    $("rid").textContent = `ID: ${data.id}`;
    $("model").textContent = data.llm?.model ? `模型：${data.llm.model}` : "";
    $("summary").textContent = `共 ${data.content?.slides?.length || 0} 张图 · ${data.content?.tags?.length || 0} 个标签`;
    $("openDir").href = data.id ? `/out-web/${encodeURIComponent(data.id)}/content.json` : "#";

    $("title").textContent = data.content?.title || "";
    $("body").textContent = data.content?.body || "";
    renderTags(data.content?.tags || []);
    renderImages(data.images || []);
    saveHistoryItem({
      id: data.id,
      prompt,
      tags: $("tags").value,
      brand: $("brand").value,
      title: data.content?.title || ""
    });
    setStatus("生成成功。");
  } catch (e) {
    setStatus(e?.message || String(e));
  } finally {
    setLoading(false);
  }
}

function fillDemo() {
  $("prompt").value =
    "帮我写一篇小红书图文：主题《低成本提升专注力》，适合上班族。语气轻松但有干货，给 5 个可执行的小技巧，最后引导收藏+评论关键词。";
  $("tags").value = "专注力, 自律, 时间管理, 打工人";
  $("brand").value = "RED BOOK";
  setStatus("");
}

$("btnGenerate").addEventListener("click", generate);
$("btnFillDemo").addEventListener("click", fillDemo);
$("clearHistory").addEventListener("click", () => {
  clearHistory();
  setStatus("已清空历史记录。");
});

$("copyTitle").addEventListener("click", async () => {
  const ok = await copyText($("title").textContent);
  setStatus(ok ? "已复制标题。" : "复制失败。");
});

$("copyBody").addEventListener("click", async () => {
  const ok = await copyText($("body").textContent);
  setStatus(ok ? "已复制正文。" : "复制失败。");
});

$("copyAll").addEventListener("click", async () => {
  const text = [
    $("title").textContent.trim(),
    $("body").textContent.trim(),
    $("tagsView").textContent.trim()
  ]
    .filter(Boolean)
    .join("\n\n");
  const ok = await copyText(text);
  setStatus(ok ? "已复制完整内容。" : "复制失败。");
});

$("prompt").addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") generate();
});

document.querySelectorAll("[data-prompt]").forEach((el) => {
  el.addEventListener("click", () => {
    $("prompt").value = el.getAttribute("data-prompt") || "";
    $("prompt").focus();
    setStatus("已填入示例提示词。");
  });
});

renderHistory();
