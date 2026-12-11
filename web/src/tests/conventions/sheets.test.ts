import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const srcRoot = join(__dirname, "..", "..");

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return vueFiles(path);
    return name.endsWith(".vue") ? [path] : [];
  });
}

describe("bottom sheets", () => {
  it("all come from BottomSheet, so they look and behave alike", () => {
    // A fixed overlay that holds its content at the bottom, in one class list
    const handRolled = /class="[^"]*\bfixed\b[^"]*"/g;
    const offenders = vueFiles(srcRoot)
      .map((path) => relative(srcRoot, path))
      .filter((path) => path !== "components/BottomSheet.vue" && !path.startsWith("tests/"))
      .filter((path) =>
        (readFileSync(join(srcRoot, path), "utf8").match(handRolled) ?? []).some(
          (attr) => /\b(inset-0|inset-x-0)\b/.test(attr) && /\bitems-end\b/.test(attr),
        ),
      );

    expect(offenders).toEqual([]);
  });
});
