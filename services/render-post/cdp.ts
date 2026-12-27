type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };

export class Browser {
  private ws!: WebSocket;
  private id = 0;
  private pending = new Map<number, Pending>();
  private child!: Deno.ChildProcess;
  private profileDir!: string;

  static async launch(executable: string): Promise<Browser> {
    const b = new Browser();
    b.profileDir = await Deno.makeTempDir({ prefix: "mixzone-render-" });
    b.child = new Deno.Command(executable, {
      args: [
        "--headless=new",
        "--remote-debugging-port=0",
        `--user-data-dir=${b.profileDir}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--hide-scrollbars",
        "--allow-file-access-from-files",
        "about:blank",
      ],
      stdout: "null",
      stderr: "piped",
    }).spawn();
    const url = await b.readWsUrl();
    b.ws = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      b.ws.onopen = () => resolve();
      b.ws.onerror = () => reject(new Error("CDP connection failed"));
    });
    b.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data as string);
      if (msg.id === undefined) return;
      const p = b.pending.get(msg.id);
      if (!p) return;
      b.pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message));
      else p.resolve(msg.result);
    };
    return b;
  }

  private async readWsUrl(): Promise<string> {
    const reader = this.child.stderr.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(buffer);
      if (match) {
        reader.releaseLock();
        this.child.stderr.cancel().catch(() => {});
        return match[1];
      }
    }
    throw new Error("browser did not start");
  }

  send<T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<T> {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise<T>((resolve, reject) => this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject }));
  }

  async newPage(width: number, height: number): Promise<Page> {
    const { targetId } = await this.send<{ targetId: string }>("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await this.send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true });
    const page = new Page(this, sessionId, targetId);
    await page.call("Page.enable");
    await page.call("Runtime.enable");
    await page.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    return page;
  }

  async close(): Promise<void> {
    try {
      await this.send("Browser.close");
    } catch {
      this.child.kill();
    }
    this.ws.close();
    await this.child.status;
    await Deno.remove(this.profileDir, { recursive: true }).catch(() => {});
  }
}

export class Page {
  constructor(private browser: Browser, private sessionId: string, private targetId: string) {}

  call<T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    return this.browser.send<T>(method, params, this.sessionId);
  }

  async evaluate<T>(expression: string): Promise<T> {
    const out = await this.call<{ result: { value: T } }>("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    return out.result.value;
  }

  async close(): Promise<void> {
    await this.browser.send("Target.closeTarget", { targetId: this.targetId });
  }
}
