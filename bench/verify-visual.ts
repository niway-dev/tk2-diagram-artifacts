#!/usr/bin/env bun
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CdpSession, findChromiumBinary } from "./lib/cdp.ts";
import type { VisualCheckResult, VisualIssue } from "./lib/types.ts";

export interface VerifyVisualOptions {
  staticOnly?: boolean;
  browserPath?: string | null;
  timeoutMs?: number;
}

interface StaticSignals {
  svgCount: number;
  hasPrefersDark: boolean;
  hasPrefersLight: boolean;
  hasDataTheme: boolean;
  hasColorSchemeCss: boolean;
  hasCssVars: boolean;
  fixedWidePxMatches: number;
}

function analyzeStaticHtml(html: string): StaticSignals {
  const svgMatches = html.match(/<svg\b/gi);
  const svgCount = svgMatches ? svgMatches.length : 0;
  const hasPrefersDark = /prefers-color-scheme\s*:\s*dark/i.test(html);
  const hasPrefersLight = /prefers-color-scheme\s*:\s*light/i.test(html);
  const hasDataTheme = /data-theme\s*=/i.test(html);
  const hasColorSchemeCss = /color-scheme\s*:/i.test(html);
  const hasCssVars = /--(?:tk2-|bg|background|foreground|surface|ink|text|card)/i.test(html);

  // Heuristic for static fallback: fixed widths > 400px without max-width
  const widthRe = /(?:^|[{;\s])width\s*:\s*(\d+)px/gi;
  let fixedWidePxMatches = 0;
  for (const m of html.matchAll(widthRe)) {
    const px = Number(m[1]);
    if (px > 400) fixedWidePxMatches += 1;
  }

  return {
    svgCount,
    hasPrefersDark,
    hasPrefersLight,
    hasDataTheme,
    hasColorSchemeCss,
    hasCssVars,
    fixedWidePxMatches,
  };
}

interface DomProbeResult {
  overflowPx: number;
  contentHeight: number;
  svgCount: number;
  svgClippedTexts: number;
  svgClipSamples: string[];
  bodyBg: string;
  bodyColor: string;
  headingColor: string;
  surfaceBg: string;
  surfaceColor: string;
  rootColorScheme: string;
}

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

function parseCssColor(raw: string): Rgba | null {
  const match = raw.match(
    /rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?\s*\)/i,
  );
  if (!match) return null;
  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
    a: match[4] !== undefined ? Number(match[4]) : 1,
  };
}

function relativeLuminance(c: Rgba): number {
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(c.r) + 0.7152 * toLinear(c.g) + 0.0722 * toLinear(c.b);
}

function contrastRatio(c1: Rgba, c2: Rgba): number {
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

function compositeOver(fg: Rgba, bg: Rgba): Rgba {
  const a = Math.max(0, Math.min(1, fg.a));
  return {
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
    a: 1,
  };
}

const DOM_PROBE_EXPRESSION = `(() => {
  const vw = window.innerWidth;
  const docSw = document.documentElement ? document.documentElement.scrollWidth : 0;
  const bodySw = document.body ? document.body.scrollWidth : 0;
  const overflowPx = Math.max(0, Math.round(Math.max(docSw, bodySw) - vw));
  const contentHeight = Math.round(
    Math.max(
      document.documentElement ? document.documentElement.scrollHeight : 0,
      document.body ? document.body.scrollHeight : 0
    )
  );

  const svgs = Array.from(document.querySelectorAll("svg"));
  let svgClippedTexts = 0;
  const svgClipSamples = [];

  for (const svg of svgs) {
    const svgRect = svg.getBoundingClientRect();
    // Skip tiny UI icons (e.g. copy button icon)
    if (svgRect.width < 28 && svgRect.height < 28) continue;
    if (svgRect.width === 0 || svgRect.height === 0) continue;

    const texts = Array.from(svg.querySelectorAll("text"));
    for (const el of texts) {
      const content = (el.textContent || "").trim();
      if (!content) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (
        r.left < svgRect.left - 3 ||
        r.right > svgRect.right + 3 ||
        r.top < svgRect.top - 3 ||
        r.bottom > svgRect.bottom + 3
      ) {
        svgClippedTexts += 1;
        if (svgClipSamples.length < 5) {
          svgClipSamples.push(content.slice(0, 48));
        }
      }
    }

    const fos = Array.from(svg.querySelectorAll("foreignObject"));
    for (const fo of fos) {
      const foRect = fo.getBoundingClientRect();
      if (foRect.width === 0 || foRect.height === 0) continue;
      const child = fo.firstElementChild;
      if (child && (child.scrollWidth > child.clientWidth + 3 || child.scrollHeight > child.clientHeight + 3)) {
        const style = getComputedStyle(child);
        if (style.overflow === "hidden" || style.overflowX === "hidden") {
          svgClippedTexts += 1;
          if (svgClipSamples.length < 5) {
            svgClipSamples.push((child.textContent || "").trim().slice(0, 48));
          }
        }
      }
    }
  }

  const rootStyle = getComputedStyle(document.documentElement);
  const bodyStyle = document.body ? getComputedStyle(document.body) : rootStyle;
  const heading = document.querySelector("h1, h2, .tk2-title");
  const headingStyle = heading ? getComputedStyle(heading) : bodyStyle;

  let surfaceBg = bodyStyle.backgroundColor;
  let surfaceColor = bodyStyle.color;
  const candidates = document.querySelectorAll(
    ".tk2-card, .tk2-kpi, .tk2-callout, .tk2-table-wrap, section, article, main, .card, .panel, div"
  );
  for (const el of candidates) {
    const st = getComputedStyle(el);
    if (st.backgroundColor && st.backgroundColor !== "rgba(0, 0, 0, 0)" && st.backgroundColor !== "transparent") {
      surfaceBg = st.backgroundColor;
      surfaceColor = st.color;
      break;
    }
  }

  return {
    overflowPx,
    contentHeight,
    svgCount: svgs.length,
    svgClippedTexts,
    svgClipSamples,
    bodyBg: bodyStyle.backgroundColor,
    bodyColor: bodyStyle.color,
    headingColor: headingStyle.color,
    surfaceBg,
    surfaceColor,
    rootColorScheme: rootStyle.colorScheme || ""
  };
})()`;

async function evaluateProbe(cdp: CdpSession, sessionId: string): Promise<DomProbeResult> {
  const res = await cdp.send(
    "Runtime.evaluate",
    {
      expression: DOM_PROBE_EXPRESSION,
      returnByValue: true,
      awaitPromise: false,
    },
    sessionId,
  );
  const result = res.result as { value?: DomProbeResult } | undefined;
  if (!result?.value) {
    throw new Error("DOM probe returned empty result");
  }
  return result.value;
}

export async function verifyArtifactHtml(
  filePath: string,
  options: VerifyVisualOptions = {},
): Promise<VisualCheckResult> {
  const absPath = resolve(filePath);
  if (!existsSync(absPath)) {
    return {
      file_path: absPath,
      passed: false,
      browser_used: false,
      browser_binary: null,
      fallback_mode: "static",
      console_errors: null,
      page_errors: null,
      overflow_728_px: null,
      overflow_360_px: null,
      svg_count: 0,
      svg_clipped_texts: null,
      dark_mode_supported: false,
      light_mode_supported: false,
      theme_adapts: null,
      content_height_728: null,
      issues: [
        {
          severity: "error",
          check: "structure",
          message: `Artifact file not found: ${absPath}`,
        },
      ],
    };
  }

  const html = readFileSync(absPath, "utf8");
  const signals = analyzeStaticHtml(html);
  const issues: VisualIssue[] = [];

  if (!html.trim()) {
    issues.push({
      severity: "error",
      check: "structure",
      message: "Artifact HTML file is empty",
    });
  }

  const browserBinary = options.staticOnly ? null : (options.browserPath ?? findChromiumBinary());

  if (!browserBinary) {
    const darkSupported =
      signals.hasPrefersDark || signals.hasDataTheme || signals.hasColorSchemeCss;
    const lightSupported =
      signals.hasPrefersLight ||
      signals.hasDataTheme ||
      signals.hasColorSchemeCss ||
      !signals.hasPrefersDark;

    if (!darkSupported) {
      issues.push({
        severity: "warn",
        check: "theme",
        message: "No prefers-color-scheme: dark or theme toggle detected in static HTML/CSS",
      });
    }
    if (signals.fixedWidePxMatches > 0) {
      issues.push({
        severity: "warn",
        check: "overflow",
        message: `Found ${signals.fixedWidePxMatches} fixed pixel width rule(s) > 400px (verify mobile 360px manually)`,
      });
    }
    issues.push({
      severity: "warn",
      check: "browser",
      message:
        "Chromium binary not found; ran static fallback only (runtime console/overflow/SVG clipping unchecked)",
    });

    const hasErrors = issues.some((i) => i.severity === "error");
    return {
      file_path: absPath,
      passed: !hasErrors && darkSupported && lightSupported,
      browser_used: false,
      browser_binary: null,
      fallback_mode: "static",
      console_errors: null,
      page_errors: null,
      overflow_728_px: null,
      overflow_360_px: null,
      svg_count: signals.svgCount,
      svg_clipped_texts: null,
      dark_mode_supported: darkSupported,
      light_mode_supported: lightSupported,
      theme_adapts: null,
      content_height_728: null,
      issues,
    };
  }

  // Serve the HTML over ephemeral loopback HTTP so scripts/styles behave consistently
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch() {
      return new Response(html, {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    },
  });

  const url = `http://127.0.0.1:${server.port}/artifact.html`;
  let cdp: CdpSession | null = null;

  try {
    cdp = await CdpSession.launch(browserBinary, options.timeoutMs ?? 15_000);
    const { targetId } = (await cdp.send("Target.createTarget", { url: "about:blank" })) as {
      targetId: string;
    };
    const { sessionId } = (await cdp.send("Target.attachToTarget", {
      targetId,
      flatten: true,
    })) as { sessionId: string };

    let consoleErrors = 0;
    let pageErrors = 0;

    cdp.on("Runtime.consoleAPICalled", (params) => {
      if (params.type === "error") {
        consoleErrors += 1;
        const args = Array.isArray(params.args) ? params.args : [];
        const msg = args
          .map((a) => {
            const rec = a as { value?: unknown; description?: string };
            return rec.description ?? String(rec.value ?? "");
          })
          .join(" ")
          .slice(0, 200);
        issues.push({
          severity: "error",
          check: "console",
          message: `Console error: ${msg || "unknown error"}`,
        });
      }
    });

    cdp.on("Runtime.exceptionThrown", (params) => {
      pageErrors += 1;
      const details = params.exceptionDetails as
        | { text?: string; exception?: { description?: string } }
        | undefined;
      const msg = (details?.exception?.description ?? details?.text ?? "Uncaught exception").slice(
        0,
        200,
      );
      issues.push({
        severity: "error",
        check: "pageerror",
        message: `Page exception: ${msg}`,
      });
    });

    cdp.on("Log.entryAdded", (params) => {
      const entry = params.entry as { level?: string; text?: string } | undefined;
      if (entry?.level === "error") {
        consoleErrors += 1;
        issues.push({
          severity: "error",
          check: "console",
          message: `Browser log error: ${(entry.text ?? "").slice(0, 200)}`,
        });
      }
    });

    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send("Log.enable", {}, sessionId);

    // Load at desktop thread width (728px) in Light mode first
    await cdp.send(
      "Emulation.setDeviceMetricsOverride",
      { width: 728, height: 900, deviceScaleFactor: 1, mobile: false },
      sessionId,
    );
    await cdp.send(
      "Emulation.setEmulatedMedia",
      { features: [{ name: "prefers-color-scheme", value: "light" }] },
      sessionId,
    );

    const loadDone = new Promise<void>((resolveLoad) => {
      const unsub = cdp!.on("Page.loadEventFired", () => {
        unsub();
        resolveLoad();
      });
      setTimeout(() => {
        unsub();
        resolveLoad();
      }, 6_000);
    });

    await cdp.send("Page.navigate", { url }, sessionId);
    await loadDone;
    await Bun.sleep(250);

    const probeLight728 = await evaluateProbe(cdp, sessionId);

    // Switch to Dark mode at 728px
    await cdp.send(
      "Emulation.setEmulatedMedia",
      { features: [{ name: "prefers-color-scheme", value: "dark" }] },
      sessionId,
    );
    await Bun.sleep(100);
    const probeDark728 = await evaluateProbe(cdp, sessionId);

    // Switch to mobile 360px CSS width in Dark mode (mobile: false prevents Chromium
    // viewport zoom-out from hiding overflow on pages missing <meta name="viewport">)
    await cdp.send(
      "Emulation.setDeviceMetricsOverride",
      { width: 360, height: 800, deviceScaleFactor: 2, mobile: false },
      sessionId,
    );
    await Bun.sleep(100);
    const probeDark360 = await evaluateProbe(cdp, sessionId);

    // Evaluate overflow
    const overflow728 = Math.max(probeLight728.overflowPx, probeDark728.overflowPx);
    const overflow360 = probeDark360.overflowPx;

    if (overflow728 > 2) {
      issues.push({
        severity: "error",
        check: "overflow",
        viewport: 728,
        message: `Horizontal overflow of ${overflow728}px at 728px width`,
      });
    }
    if (overflow360 > 2) {
      issues.push({
        severity: "error",
        check: "overflow",
        viewport: 360,
        message: `Horizontal overflow of ${overflow360}px at 360px width`,
      });
    }

    // Evaluate SVG clipping
    const clippedTexts = Math.max(probeLight728.svgClippedTexts, probeDark360.svgClippedTexts);
    if (clippedTexts > 0) {
      const samples = [
        ...new Set([...probeLight728.svgClipSamples, ...probeDark360.svgClipSamples]),
      ];
      issues.push({
        severity: "error",
        check: "svg_clipping",
        message: `${clippedTexts} SVG text element(s) clipped outside bounds${samples.length ? ` (e.g. "${samples.join('", "')}")` : ""}`,
      });
    }

    // Evaluate Light & Dark theme support
    const themeAdapts =
      probeLight728.bodyBg !== probeDark728.bodyBg ||
      probeLight728.bodyColor !== probeDark728.bodyColor ||
      probeLight728.headingColor !== probeDark728.headingColor ||
      probeLight728.surfaceBg !== probeDark728.surfaceBg ||
      probeLight728.surfaceColor !== probeDark728.surfaceColor;

    const lightCanvas: Rgba = { r: 255, g: 255, b: 255, a: 1 };
    const darkCanvas: Rgba = { r: 17, g: 18, b: 20, a: 1 };

    const evalModeReadability = (
      probe: DomProbeResult,
      hostCanvas: Rgba,
      expectedMode: "light" | "dark",
    ): { readable: boolean; bgLuminance: number; contrast: number } => {
      const parsedBodyBg = parseCssColor(probe.bodyBg) ?? { r: 0, g: 0, b: 0, a: 0 };
      const parsedSurfaceBg = parseCssColor(probe.surfaceBg) ?? parsedBodyBg;
      const effectiveBg =
        parsedBodyBg.a > 0.1
          ? compositeOver(parsedBodyBg, hostCanvas)
          : parsedSurfaceBg.a > 0.1
            ? compositeOver(parsedSurfaceBg, hostCanvas)
            : hostCanvas;

      const textColor =
        parseCssColor(probe.headingColor) ??
        parseCssColor(probe.bodyColor) ??
        (expectedMode === "dark"
          ? { r: 240, g: 240, b: 240, a: 1 }
          : { r: 20, g: 20, b: 20, a: 1 });
      const effectiveText = compositeOver(textColor, effectiveBg);
      const ratio = contrastRatio(effectiveText, effectiveBg);
      return {
        readable: ratio >= 3.0,
        bgLuminance: relativeLuminance(effectiveBg),
        contrast: Math.round(ratio * 100) / 100,
      };
    };

    const lightEval = evalModeReadability(probeLight728, lightCanvas, "light");
    const darkEval = evalModeReadability(probeDark728, darkCanvas, "dark");

    // A hardcoded light-only page (white bg in dark mode with no adaptation) fails dark mode.
    // A hardcoded dark-only page (dark bg in light mode with no adaptation) fails light mode.
    const lightModeSupported =
      lightEval.readable && (themeAdapts || signals.hasDataTheme || lightEval.bgLuminance >= 0.4);
    const darkModeSupported =
      darkEval.readable &&
      (themeAdapts ||
        signals.hasPrefersDark ||
        signals.hasDataTheme ||
        darkEval.bgLuminance <= 0.3);

    if (!lightModeSupported) {
      issues.push({
        severity: "error",
        check: "theme",
        theme: "light",
        message: `Light mode unsupported or unreadable (contrast=${lightEval.contrast}, bgLum=${lightEval.bgLuminance.toFixed(2)}, adapts=${themeAdapts})`,
      });
    }
    if (!darkModeSupported) {
      issues.push({
        severity: "error",
        check: "theme",
        theme: "dark",
        message: `Dark mode unsupported or unreadable (contrast=${darkEval.contrast}, bgLum=${darkEval.bgLuminance.toFixed(2)}, adapts=${themeAdapts})`,
      });
    }

    const passed =
      consoleErrors === 0 &&
      pageErrors === 0 &&
      overflow728 <= 2 &&
      overflow360 <= 2 &&
      clippedTexts === 0 &&
      lightModeSupported &&
      darkModeSupported;

    return {
      file_path: absPath,
      passed,
      browser_used: true,
      browser_binary: browserBinary,
      fallback_mode: "chromium-cdp",
      console_errors: consoleErrors,
      page_errors: pageErrors,
      overflow_728_px: overflow728,
      overflow_360_px: overflow360,
      svg_count: probeLight728.svgCount,
      svg_clipped_texts: clippedTexts,
      dark_mode_supported: darkModeSupported,
      light_mode_supported: lightModeSupported,
      theme_adapts: themeAdapts,
      content_height_728: probeLight728.contentHeight,
      issues,
    };
  } finally {
    if (cdp) {
      await cdp.close();
    }
    server.stop(true);
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  let jsonOut = false;
  let staticOnly = false;
  const files: string[] = [];

  for (const arg of args) {
    if (arg === "--json") {
      jsonOut = true;
    } else if (arg === "--static-only") {
      staticOnly = true;
    } else if (arg === "-h" || arg === "--help") {
      console.log("Usage: bun run bench/verify-visual.ts <file.html...> [--json] [--static-only]");
      process.exit(0);
    } else {
      files.push(arg);
    }
  }

  if (files.length === 0) {
    console.error("Error: provide at least one HTML file path.");
    process.exit(2);
  }

  const results: VisualCheckResult[] = [];
  for (const file of files) {
    results.push(await verifyArtifactHtml(file, { staticOnly }));
  }

  if (jsonOut) {
    console.log(JSON.stringify(results.length === 1 ? results[0] : results, null, 2));
  } else {
    for (const r of results) {
      const badge = r.passed ? "PASS" : "FAIL";
      console.log(
        `[${badge}] ${r.file_path} (${r.fallback_mode}) | console_err=${r.console_errors ?? "n/a"} | overflow728=${r.overflow_728_px ?? "n/a"}px | overflow360=${r.overflow_360_px ?? "n/a"}px | svgs=${r.svg_count} clipped=${r.svg_clipped_texts ?? "n/a"} | dark=${r.dark_mode_supported} light=${r.light_mode_supported}`,
      );
      for (const issue of r.issues) {
        console.log(`   - [${issue.severity.toUpperCase()}][${issue.check}] ${issue.message}`);
      }
    }
  }

  const allPassed = results.every((r) => r.passed);
  process.exit(allPassed ? 0 : 1);
}

if (import.meta.main) {
  await main();
}
