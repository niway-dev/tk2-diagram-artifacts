import { describe, expect, test } from "bun:test";
import { fileUrl, openFile, openerFor, spawnDetached, type OpenerSpec } from "./open.ts";

describe("openerFor", () => {
  test("uses `open` on macOS", () => {
    expect(openerFor("darwin", "/tmp/a.html")).toEqual({ command: "open", args: ["/tmp/a.html"] });
  });

  test("uses `xdg-open` on Linux and other unix platforms", () => {
    expect(openerFor("linux", "/tmp/a.html")).toEqual({
      command: "xdg-open",
      args: ["/tmp/a.html"],
    });
    expect(openerFor("freebsd", "/tmp/a.html").command).toBe("xdg-open");
  });

  test("uses cmd's `start` on Windows with an empty window title and a quoted path", () => {
    const spec = openerFor("win32", "C:\\Users\\me\\My Docs\\a & b.html");
    expect(spec.command).toBe("cmd");
    expect(spec.windowsVerbatimArguments).toBe(true);
    expect(spec.args).toEqual(["/d", "/s", "/c", 'start "" "C:\\Users\\me\\My Docs\\a & b.html"']);
  });
});

describe("fileUrl", () => {
  test("builds an absolute file:// URL", () => {
    expect(fileUrl("/tmp/tk2/brief-a1b2.html")).toBe("file:///tmp/tk2/brief-a1b2.html");
  });

  test("percent-encodes spaces, non-ASCII and URL-significant characters", () => {
    expect(fileUrl("/tmp/my docs/café #1?.html")).toBe(
      "file:///tmp/my%20docs/caf%C3%A9%20%231%3F.html",
    );
  });
});

describe("openFile", () => {
  test("reports opened: true and passes the platform opener to the spawner", async () => {
    const calls: OpenerSpec[] = [];
    const outcome = await openFile("/tmp/a.html", {
      platform: "linux",
      spawner: async (spec) => {
        calls.push(spec);
        return { ok: true };
      },
    });
    expect(outcome).toEqual({ opened: true });
    expect(calls).toEqual([{ command: "xdg-open", args: ["/tmp/a.html"] }]);
  });

  test("refuses to hand cmd a Windows path it would re-interpret (%VAR% expansion)", async () => {
    let called = false;
    const outcome = await openFile("C:\\x\\%PATH%.html", {
      platform: "win32",
      spawner: async () => {
        called = true;
        return { ok: true };
      },
    });
    expect(called).toBe(false);
    expect(outcome.opened).toBe(false);
    expect(outcome.openError).toContain("cmd");
  });

  test("reports opened: false with a short openError when the spawner fails", async () => {
    const outcome = await openFile("/tmp/a.html", {
      platform: "linux",
      spawner: async () => ({ ok: false, error: "spawn xdg-open ENOENT" }),
    });
    expect(outcome).toEqual({ opened: false, openError: "spawn xdg-open ENOENT" });
  });

  test("never throws when the spawner throws, and keeps openError to one short line", async () => {
    const outcome = await openFile("/tmp/a.html", {
      platform: "darwin",
      spawner: async () => {
        throw new Error(`boom\n${"x".repeat(500)}`);
      },
    });
    expect(outcome.opened).toBe(false);
    expect(outcome.openError).toBeDefined();
    expect(outcome.openError!.includes("\n")).toBe(false);
    expect(outcome.openError!.length).toBeLessThanOrEqual(200);
  });
});

describe("spawnDetached (real spawn of harmless commands, no browser)", () => {
  test("fails with an error message when the command does not exist", async () => {
    const res = await spawnDetached({ command: "tk2-no-such-opener-binary", args: [] });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.length).toBeGreaterThan(0);
  });

  test("fails when the opener exits non-zero", async () => {
    const res = await spawnDetached({
      command: process.execPath,
      args: ["-e", "process.exit(3)"],
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("3");
  });

  test("succeeds when the opener exits zero", async () => {
    const res = await spawnDetached({ command: process.execPath, args: ["-e", ""] });
    expect(res).toEqual({ ok: true });
  });
});
