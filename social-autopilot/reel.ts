import { Browser } from "../services/render-post/cdp.ts";
import { templateUrl } from "../services/render-post/render.ts";

export const REEL_FPS = 30;
export const REEL_SIZE = { width: 1080, height: 1920 };

export interface ReelResult {
  video: Uint8Array;
  seconds: number;
  problems: string[];
}

export function pickMusic(files: string[], day: Date): string | null {
  const tracks = files.filter((f) => /\.(mp3|m4a|wav|aac)$/i.test(f)).sort();
  if (tracks.length === 0) return null;
  const n = Math.floor(day.getTime() / 86_400_000);
  return tracks[n % tracks.length];
}

export async function musicFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  try {
    for await (const e of Deno.readDir(dir)) if (e.isFile) out.push(`${dir}/${e.name}`);
  } catch {
    return [];
  }
  return out;
}

export function ffmpegArgs(seconds: number, music: string | null, outPath: string): string[] {
  const fadeOut = Math.max(0, seconds - 1.2).toFixed(2);
  const audioIn = music ? ["-stream_loop", "-1", "-i", music] : ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100"];
  const audioFilter = music ? ["-af", `afade=t=in:st=0:d=0.4,afade=t=out:st=${fadeOut}:d=1.2,loudnorm=I=-14:TP=-1.5:LRA=11`] : [];
  return [
    "-y",
    "-loglevel",
    "error",
    "-f",
    "image2pipe",
    "-framerate",
    String(REEL_FPS),
    "-c:v",
    "mjpeg",
    "-i",
    "-",
    ...audioIn,
    "-map",
    "0:v",
    "-map",
    "1:a",
    "-t",
    seconds.toFixed(2),
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-profile:v",
    "high",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    "-r",
    String(REEL_FPS),
    ...audioFilter,
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-ar",
    "44100",
    "-movflags",
    "+faststart",
    outPath,
  ];
}

export async function renderReel(
  browser: Browser,
  templatesDir: string,
  data: Record<string, unknown>,
  outPath: string,
  music: string | null,
  ffmpeg = Deno.env.get("FFMPEG_PATH") ?? "ffmpeg",
): Promise<ReelResult> {
  const page = await browser.newPage(REEL_SIZE.width, REEL_SIZE.height);
  try {
    await page.call("Page.addScriptToEvaluateOnNewDocument", { source: `window.MIXZONE_DATA = ${JSON.stringify(data)};` });
    await page.call("Page.navigate", { url: templateUrl(templatesDir, "transfer-reel.html", 1) });
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      if (await page.evaluate<boolean>("document.body && document.body.dataset.ready === '1'")) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!(await page.evaluate<boolean>("document.body.dataset.ready === '1'"))) throw new Error("reel template not ready");
    const problemText = await page.evaluate<string>("document.body.dataset.problems || ''");
    const problems = problemText ? problemText.split("; ") : [];
    const seconds = await page.evaluate<number>("window.reelDuration");
    const frames = Math.round(seconds * REEL_FPS);

    const proc = new Deno.Command(ffmpeg, { args: ffmpegArgs(seconds, music, outPath), stdin: "piped", stdout: "null", stderr: "piped" })
      .spawn();
    const writer = proc.stdin.getWriter();
    for (let i = 0; i < frames; i++) {
      await page.evaluate(`window.reelSeek(${(i / REEL_FPS).toFixed(4)})`);
      const shot = await page.call<{ data: string }>("Page.captureScreenshot", {
        format: "jpeg",
        quality: 95,
        clip: { x: 0, y: 0, width: REEL_SIZE.width, height: REEL_SIZE.height, scale: 1 },
        captureBeyondViewport: false,
      });
      await writer.write(Uint8Array.from(atob(shot.data), (c) => c.charCodeAt(0)));
    }
    await writer.close();
    const { code, stderr } = await proc.output();
    if (code !== 0) throw new Error(`ffmpeg ${code}: ${new TextDecoder().decode(stderr).slice(0, 400)}`);
    return { video: await Deno.readFile(outPath), seconds, problems };
  } finally {
    await page.close();
  }
}

export function coverArgs(color: string): string[] {
  const c = /^#[0-9a-fA-F]{6}$/.test(color) ? `0x${color.slice(1)}` : "0x14185A";
  return ["-loglevel", "error", "-f", "image2pipe", "-i", "-", "-vf", `pad=1080:1920:0:285:color=${c}`, "-frames:v", "1", "-q:v", "2", "-f", "image2", "-c:v", "mjpeg", "pipe:1"];
}

export function stillArgs(seconds: number, outPath: string): string[] {
  return [
    "-y", "-loglevel", "error",
    "-f", "image2pipe", "-c:v", "mjpeg", "-loop", "1", "-framerate", String(REEL_FPS), "-i", "-",
    "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100",
    "-map", "0:v", "-map", "1:a", "-t", seconds.toFixed(2),
    "-c:v", "libx264", "-preset", "medium", "-profile:v", "high", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(REEL_FPS),
    "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-movflags", "+faststart",
    outPath,
  ];
}

export async function stillReel(jpeg: Uint8Array, seconds: number, outPath: string, ffmpeg = Deno.env.get("FFMPEG_PATH") ?? "ffmpeg"): Promise<Uint8Array> {
  const proc = new Deno.Command(ffmpeg, { args: stillArgs(seconds, outPath), stdin: "piped", stdout: "null", stderr: "piped" }).spawn();
  const w = proc.stdin.getWriter();
  await w.write(jpeg);
  await w.close();
  const { code, stderr } = await proc.output();
  if (code !== 0) throw new Error(`still ffmpeg ${code}: ${new TextDecoder().decode(stderr).slice(0, 300)}`);
  return await Deno.readFile(outPath);
}

export async function reelCover(plakat: Uint8Array, color: string, ffmpeg = Deno.env.get("FFMPEG_PATH") ?? "ffmpeg"): Promise<Uint8Array> {
  const proc = new Deno.Command(ffmpeg, { args: coverArgs(color), stdin: "piped", stdout: "piped", stderr: "piped" }).spawn();
  const w = proc.stdin.getWriter();
  await w.write(plakat);
  await w.close();
  const { code, stdout, stderr } = await proc.output();
  if (code !== 0) throw new Error(`cover ffmpeg ${code}: ${new TextDecoder().decode(stderr).slice(0, 300)}`);
  return stdout;
}
