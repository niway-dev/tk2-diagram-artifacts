import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * Locate an installed Chromium/Chrome executable without requiring npm Playwright
 * to be installed in `node_modules`. Checks env overrides, ms-playwright cache,
 * and standard system paths.
 */
export function findChromiumBinary(): string | null {
  const envCandidates = [
    process.env.CHROME_PATH,
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    process.env.CHROMIUM_PATH,
  ].filter((p): p is string => Boolean(p && p.trim()));

  for (const candidate of envCandidates) {
    if (existsSync(candidate)) return candidate;
  }

  // Check Playwright browser cache (~/.cache/ms-playwright or macOS Library)
  const playwrightCacheDirs = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    join(homedir(), ".cache", "ms-playwright"),
    join(homedir(), "Library", "Caches", "ms-playwright"),
  ].filter((p): p is string => Boolean(p));

  for (const cacheDir of playwrightCacheDirs) {
    if (!existsSync(cacheDir)) continue;
    let entries: string[];
    try {
      entries = readdirSync(cacheDir).sort().reverse();
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (entry.startsWith("chromium-")) {
        const candidates = [
          join(cacheDir, entry, "chrome-linux64", "chrome"),
          join(cacheDir, entry, "chrome-linux", "chrome"),
          join(cacheDir, entry, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"),
          join(
            cacheDir,
            entry,
            "chrome-mac-arm64",
            "Google Chrome for Testing.app",
            "Contents",
            "MacOS",
            "Google Chrome for Testing",
          ),
        ];
        for (const c of candidates) {
          if (existsSync(c)) return c;
        }
      }
      if (entry.startsWith("chromium_headless_shell-")) {
        const candidates = [
          join(cacheDir, entry, "chrome-headless-shell-linux64", "chrome-headless-shell"),
          join(cacheDir, entry, "chrome-headless-shell-linux", "chrome-headless-shell"),
        ];
        for (const c of candidates) {
          if (existsSync(c)) return c;
        }
      }
    }
  }

  // Check PATH and standard OS locations
  const whichNames = ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable"];
  for (const name of whichNames) {
    const resolved = Bun.which(name);
    if (resolved && existsSync(resolved)) return resolved;
  }

  const macSystemPaths = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ];
  for (const p of macSystemPaths) {
    if (existsSync(p)) return p;
  }

  return null;
}

interface PendingRpc {
  resolve: (value: Record<string, unknown>) => void;
  reject: (err: Error) => void;
}

type EventListener = (params: Record<string, unknown>) => void;

export class CdpSession {
  private proc: ReturnType<typeof Bun.spawn>;
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<number, PendingRpc>();
  private listeners = new Map<string, Set<EventListener>>();
  private closed = false;

  private constructor(proc: ReturnType<typeof Bun.spawn>, ws: WebSocket) {
    this.proc = proc;
    this.ws = ws;
    this.ws.addEventListener("message", (event) => {
      const data = typeof event.data === "string" ? event.data : "";
      if (!data) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data) as Record<string, unknown>;
      } catch {
        return;
      }

      if (typeof msg.id === "number") {
        const rpc = this.pending.get(msg.id);
        if (!rpc) return;
        this.pending.delete(msg.id);
        if (msg.error && typeof msg.error === "object") {
          const errObj = msg.error as { message?: string };
          rpc.reject(new Error(errObj.message ?? "CDP command failed"));
        } else {
          rpc.resolve((msg.result as Record<string, unknown>) ?? {});
        }
        return;
      }

      if (typeof msg.method === "string") {
        const set = this.listeners.get(msg.method);
        if (set) {
          const params = (msg.params as Record<string, unknown>) ?? {};
          for (const listener of set) {
            listener(params);
          }
        }
      }
    });
  }

  static async launch(binaryPath: string, timeoutMs = 15_000): Promise<CdpSession> {
    const proc = Bun.spawn(
      [
        binaryPath,
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-extensions",
        "--no-first-run",
        "--mute-audio",
        "--remote-debugging-port=0",
        "about:blank",
      ],
      {
        stdout: "ignore",
        stderr: "pipe",
      },
    );

    const wsUrl = await waitForDevToolsUrl(proc.stderr as ReadableStream<Uint8Array>, timeoutMs);

    const ws = new WebSocket(wsUrl);
    await new Promise<void>((resolveOpen, rejectOpen) => {
      const timer = setTimeout(
        () => rejectOpen(new Error("CDP WebSocket open timeout")),
        timeoutMs,
      );
      ws.addEventListener(
        "open",
        () => {
          clearTimeout(timer);
          resolveOpen();
        },
        { once: true },
      );
      ws.addEventListener(
        "error",
        () => {
          clearTimeout(timer);
          rejectOpen(new Error("CDP WebSocket connection error"));
        },
        { once: true },
      );
    });

    return new CdpSession(proc, ws);
  }

  on(method: string, listener: EventListener): () => void {
    let set = this.listeners.get(method);
    if (!set) {
      set = new Set();
      this.listeners.set(method, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  }

  send(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
  ): Promise<Record<string, unknown>> {
    if (this.closed) {
      return Promise.reject(new Error("CDP session already closed"));
    }
    const id = this.nextId++;
    const payload: Record<string, unknown> = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;

    return new Promise((resolveRpc, rejectRpc) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        rejectRpc(new Error(`CDP timeout on ${method}`));
      }, 15_000);

      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolveRpc(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          rejectRpc(err);
        },
      });

      this.ws.send(JSON.stringify(payload));
    });
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    try {
      this.ws.close();
    } catch {
      // ignore
    }
    try {
      this.proc.kill();
    } catch {
      // ignore
    }
    await this.proc.exited.catch(() => undefined);
  }
}

async function waitForDevToolsUrl(
  stderr: ReadableStream<Uint8Array>,
  timeoutMs: number,
): Promise<string> {
  const reader = stderr.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const deadline = Date.now() + timeoutMs;
  try {
    while (Date.now() < deadline) {
      const remaining = Math.max(100, deadline - Date.now());
      const readPromise = reader.read();
      const timeoutPromise = new Promise<{ done: true; value: undefined }>((resolveTimeout) =>
        setTimeout(() => resolveTimeout({ done: true, value: undefined }), remaining),
      );
      const { done, value } = await Promise.race([readPromise, timeoutPromise]);
      if (value) {
        buffer += decoder.decode(value, { stream: true });
        const match = buffer.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (match && match[1]) {
          return match[1];
        }
      }
      if (done) break;
    }
  } finally {
    reader.releaseLock();
  }

  throw new Error(
    `Timed out waiting for Chromium DevTools endpoint. Stderr tail: ${buffer.slice(-400)}`,
  );
}
