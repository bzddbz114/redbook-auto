import path from "node:path";
import puppeteer from "puppeteer-core";
import { detectBrowserExecutablePath } from "../browser.js";
import { ensureDir, resolveRepoPath } from "../utils.js";

async function gotoAny(page, urls) {
  let lastErr = null;
  for (const u of urls) {
    try {
      await page.goto(u, { waitUntil: "domcontentloaded" });
      return u;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error("无法打开小红书发布页。");
}

async function waitForCreatorReady(page, timeoutMs = 0) {
  await page.waitForFunction(
    () => {
      const candidates = Array.from(document.querySelectorAll("button,a,[role='button']"));
      return candidates.some((el) => /发布笔记|新建笔记|发布图文|发布内容|笔记发布/.test(el.innerText || ""));
    },
    { timeout: timeoutMs }
  );
}

async function clickFirstByText(page, texts) {
  for (const t of texts) {
    const handles = await page.$x(
      `//*[self::button or self::a or @role='button' or @role='menuitem'][contains(normalize-space(string(.)),"${t}")]`
    );
    for (const h of handles) {
      const box = await h.boundingBox();
      if (!box) continue;
      try {
        await h.click({ delay: 20 });
        return true;
      } catch {}
    }
  }
  return false;
}

async function openNewNote(page) {
  await clickFirstByText(page, ["发布笔记", "新建笔记", "发布图文", "发布内容", "笔记发布", "发布"]);
}

async function uploadImages(page, imagePaths) {
  const inputs = await page.$$("input[type='file']");
  if (!inputs.length) throw new Error("未找到图片上传控件（input[type=file]）。");
  let lastErr = null;
  for (const input of inputs) {
    try {
      const box = await input.boundingBox();
      if (!box) continue;
      await input.uploadFile(...imagePaths);
      return;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error("上传图片失败。");
}

async function fillTitle(page, title) {
  const sel = ["input[placeholder*='标题']", "textarea[placeholder*='标题']", "input", "textarea"];
  for (const s of sel) {
    const nodes = await page.$$(s);
    for (const n of nodes) {
      const box = await n.boundingBox();
      if (!box) continue;
      try {
        await n.click({ clickCount: 3 });
        await page.keyboard.type(String(title ?? "").trim(), { delay: 5 });
        return;
      } catch {}
    }
  }
  throw new Error("未找到标题输入框。");
}

async function fillBody(page, body) {
  const candidates = [
    "textarea[placeholder*='正文']",
    "textarea[placeholder*='分享']",
    "textarea",
    "div[contenteditable='true']"
  ];
  for (const s of candidates) {
    const nodes = await page.$$(s);
    for (const n of nodes) {
      const box = await n.boundingBox();
      if (!box) continue;
      try {
        await n.click({ clickCount: 1 });
        await page.keyboard.down("Control");
        await page.keyboard.press("KeyA");
        await page.keyboard.up("Control");
        await page.keyboard.type(String(body ?? ""), { delay: 5 });
        return;
      } catch {}
    }
  }
  throw new Error("未找到正文输入区域。");
}

async function publish(page) {
  await clickFirstByText(page, ["发布", "发布笔记", "确认发布", "确定"]);
}

export async function publishToXiaohongshu(
  {
    title,
    body,
    imagePaths
  },
  {
    headless = false,
    userDataDir = resolveRepoPath(".user-data", "xhs"),
    slowMo = 0
  } = {}
) {
  await ensureDir(userDataDir);
  const executablePath = await detectBrowserExecutablePath();
  if (!executablePath) {
    throw new Error("未找到可用的本地浏览器（Edge/Chrome）。可通过环境变量 BROWSER_EXECUTABLE_PATH 指定。");
  }

  const browser = await puppeteer.launch({
    headless: headless ? "new" : false,
    executablePath,
    userDataDir: path.resolve(userDataDir),
    slowMo,
    defaultViewport: { width: 1400, height: 900 }
  });

  try {
    const pages = await browser.pages();
    const page = pages[0] ?? (await browser.newPage());
    await gotoAny(page, [
      "https://www.xiaohongshu.com/creator",
      "https://creator.xiaohongshu.com/",
      "https://creator.xiaohongshu.com/publish"
    ]);

    try {
      await waitForCreatorReady(page, 10000);
    } catch {
      if (headless) {
        throw new Error("检测到需要登录小红书创作平台；请使用非 headless 模式先登录一次并保存会话。");
      }
      process.stdout.write("请在打开的浏览器里完成登录（短信/扫码均可），登录完成后本程序会继续自动发布…\n");
      await waitForCreatorReady(page, 10 * 60 * 1000);
    }
    await openNewNote(page);

    await page.waitForTimeout(1200);
    await uploadImages(page, imagePaths);

    await page.waitForTimeout(1500);
    await fillTitle(page, title);
    await fillBody(page, body);

    await page.waitForTimeout(800);
    await publish(page);

    await page.waitForTimeout(3000);
    return { ok: true, currentUrl: page.url() };
  } finally {
    await browser.close();
  }
}
