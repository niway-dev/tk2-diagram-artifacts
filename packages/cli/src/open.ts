import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";

/**
 * `--open` support. This is the only place `tk2` spawns a process, and only
 * when the user passes `--open`. It hands one local file to the OS opener.
 */

export interface OpenerSpec {
  command: string;
  args: string[];
  /** Windows only: pass `args` to `cmd` without Node re-quoting them. */
  windowsVerbatimArguments?: boolean;
}

export type SpawnOutcome = { ok: true } | { ok: false; error: string };
export type Spawner = (spec: OpenerSpec) => Promise<SpawnOutcome>;

export interface OpenOutcome {
  opened: boolean;
  openError?: string;
}

export interface OpenDeps {
  platform?: NodeJS.Platform;
  spawner?: Spawner;
}

const OPEN_ERROR_MAX = 200;
// An opener that is still alive after this long has handed off to the browser
// (some `xdg-open` implementations stay attached); treat it as launched.
const OPENER_GRACE_MS = 500;

/** Absolute, percent-encoded `file://` URL for a local path. */
export function fileUrl(absolutePath: string): string {
  return pathToFileURL(absolutePath).href;
}

/** The OS opener for `file`: `open` (macOS), `start` (Windows), `xdg-open` (everything else). */
export function openerFor(platform: NodeJS.Platform, file: string): OpenerSpec {
  if (platform === "darwin") {
    return { command: "open", args: [file] };
  }
  if (platform === "win32") {
    // `start` is a cmd builtin; the empty "" is its window-title argument.
    return {
      command: "cmd",
      args: ["/d", "/s", "/c", `start "" "${file}"`],
      windowsVerbatimArguments: true,
    };
  }
  return { command: "xdg-open", args: [file] };
}

function shortError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const oneLine = msg.replace(/\s+/g, " ").trim() || "unknown error";
  return oneLine.length > OPEN_ERROR_MAX ? `${oneLine.slice(0, OPEN_ERROR_MAX - 1)}…` : oneLine;
}

/** Launch `spec` detached from this process. Resolves once it is clearly started or has failed. */
export const spawnDetached: Spawner = (spec) =>
  new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = (outcome: SpawnOutcome) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(outcome);
    };

    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(spec.command, spec.args, {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        windowsVerbatimArguments: spec.windowsVerbatimArguments,
      });
    } catch (err) {
      settle({ ok: false, error: shortError(err) });
      return;
    }

    child.once("error", (err) => settle({ ok: false, error: shortError(err) }));
    child.once("exit", (code, signal) =>
      settle(
        code === 0
          ? { ok: true }
          : {
              ok: false,
              error: `${spec.command} exited with ${code ?? signal ?? "unknown status"}`,
            },
      ),
    );
    child.unref();
    timer = setTimeout(() => settle({ ok: true }), OPENER_GRACE_MS);
  });

/** Open `file` with the OS opener. Never throws: failures come back as `opened: false`. */
export async function openFile(file: string, deps: OpenDeps = {}): Promise<OpenOutcome> {
  const platform = deps.platform ?? process.platform;
  const spawner = deps.spawner ?? spawnDetached;
  // cmd expands %VAR% even inside double quotes, so such a path would reach `start` rewritten.
  if (platform === "win32" && /[%"]/.test(file)) {
    return {
      opened: false,
      openError: 'path contains "%" or a quote, which cmd cannot open safely',
    };
  }
  try {
    const outcome = await spawner(openerFor(platform, file));
    return outcome.ok ? { opened: true } : { opened: false, openError: shortError(outcome.error) };
  } catch (err) {
    return { opened: false, openError: shortError(err) };
  }
}
