import { describe, expect, test } from "bun:test";
import { parseFlags } from "./args.ts";
import { CliError } from "./formats.ts";

describe("parseFlags", () => {
  test("treats bare '-' as positional stdin and as value for -o", () => {
    const parsed = parseFlags(["-", "-o", "-", "-f", "svg", "--standalone"], {
      output: { type: "string", short: "o" },
      format: { type: "string", short: "f" },
      standalone: { type: "boolean" },
    });
    expect(parsed.positionals).toEqual(["-"]);
    expect(parsed.flags).toEqual({
      output: "-",
      format: "svg",
      standalone: true,
    });
  });

  test("supports --flag=value syntax", () => {
    const parsed = parseFlags(["spec.yaml", "--theme=dark", "--lang=es"], {
      theme: { type: "string", short: "t" },
      lang: { type: "string", short: "l" },
    });
    expect(parsed.positionals).toEqual(["spec.yaml"]);
    expect(parsed.flags).toEqual({ theme: "dark", lang: "es" });
  });

  test("rejects unknown flags with exit code 2", () => {
    try {
      parseFlags(["--bogus"], {});
      expect.unreachable("should throw");
    } catch (err) {
      expect(err).toBeInstanceOf(CliError);
      expect((err as CliError).exitCode).toBe(2);
      expect((err as CliError).code).toBe("UNKNOWN_FLAG");
    }
  });
});
