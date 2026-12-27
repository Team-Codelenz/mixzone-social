import { Browser } from "./cdp.ts";

export const SIZES: Record<string, { width: number; height: number }> = {
  feed: { width: 1080, height: 1350 },
  carousel: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
  x: { width: 1600, height: 900 },
  profil: { width: 1080, height: 1080 },
};

export interface RenderJob {
  template: string;
  format: string;
  slides: number;
  data: Record<string, unknown>;
  type?: "png" | "jpeg";
}

export interface RenderResult {
  images: Uint8Array[];
  problems: string[];
}

export function templateUrl(templatesDir: string, template: string, slide: number): string {
  if (!/^[a-z0-9-]+\.html$/.test(template)) throw new Error(`invalid template ${template}`);
  const dir = templatesDir.replaceAll("\\", "/").replace(/\/$/, "");
  const prefix = dir.startsWith("/") ? "file://" : "file:///";
  return `${prefix}${dir}/${template}?slide=${slide}`;
}

export async function renderJob(
  browser: Browser,
  templatesDir: string,
  job: RenderJob,
  timeoutMs = 20000,
): Promise<RenderResult> {
  const size = SIZES[job.format];
  if (!size) throw new Error(`unknown format ${job.format}`);
  const images: Uint8Array[] = [];
  const problems: string[] = [];
  for (let slide = 1; slide <= job.slides; slide++) {
    const page = await browser.newPage(size.width, size.height);
    try {
      await page.call("Page.addScriptToEvaluateOnNewDocument", { source: `window.MIXZONE_DATA = ${JSON.stringify(job.data)};` });
      await page.call("Page.navigate", { url: templateUrl(templatesDir, job.template, slide) });
      const deadline = Date.now() + timeoutMs;
      let ready = false;
      while (Date.now() < deadline) {
        ready = await page.evaluate<boolean>("document.body && document.body.dataset.ready === '1'");
        if (ready) break;
        await new Promise((r) => setTimeout(r, 200));
      }
      if (!ready) {
        problems.push(`slide ${slide}: not ready`);
        continue;
      }
      const p = await page.evaluate<string>("document.body.dataset.problems || ''");
      if (p) problems.push(`slide ${slide}: ${p}`);
      const shot = await page.call<{ data: string }>("Page.captureScreenshot", {
        format: job.type ?? "png",
        ...(job.type === "jpeg" ? { quality: 92 } : {}),
        clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 },
        captureBeyondViewport: false,
      });
      images.push(Uint8Array.from(atob(shot.data), (c) => c.charCodeAt(0)));
    } finally {
      await page.close();
    }
  }
  return { images, problems };
}
