import { describe, test, expect } from "bun:test";
import {
  greekLabel,
  completionEntries,
  findLibraryEntryByAlias,
  entryText,
  entrySource,
  referenceAlias,
  escapeHtml,
} from "../../src/ui/helpers.ts";
import type { Entry } from "../../src/storage/index.ts";
const entry: Entry = {
  version: 1,
  id: "example",
  puzzle: "3x3x3",
  notation: 1,
  name: "Setup",
  expression: "$a R",
  bindings: [
    { kind: "local", name: "a", expression: "U" },
    { kind: "saved", name: "b", targetId: "stable" },
  ],
};
describe("workspace helpers", () => {
  test("converts all Greek names and capitals", () => {
    const names =
      "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega".split(
        " ",
      );
    [..."αβγδεζηθικλμνξοπρστυφχψω"].forEach((letter, i) => {
      expect(greekLabel(names[i]!)).toBe(letter);
      expect(greekLabel(names[i]![0]!.toUpperCase() + names[i]!.slice(1))).toBe(
        letter.toUpperCase(),
      );
    });
  });
  test("preserves ordinary labels", () => {
    expect(greekLabel("piece 1")).toBe("piece 1");
    expect(greekLabel("")).toBe("");
  });
  test("filters completion by name without binding", () => {
    expect(completionEntries([entry], "SET")).toEqual([entry]);
    expect(completionEntries([entry], "other")).toEqual([]);
    expect(entry.bindings).toHaveLength(2);
  });
  test("restores local definitions and stable links", () => {
    expect(entryText(entry)).toBe("$a = U\n$a R");
    expect(entrySource(entry).links).toEqual([
      { alias: "b", target: "stable" },
    ]);
    expect(entrySource(entry).locals?.[0]?.name).toBe("a");
  });
  test("makes display names usable as aliases", () => {
    expect(referenceAlias("3×3 setup")).toBe("sequence_3_3_setup");
  });
  test("resolves library entries by exact name or sanitized alias", () => {
    const spaced: Entry = { ...entry, id: "spaced", name: "T perm" };
    expect(findLibraryEntryByAlias([entry, spaced], "Setup")).toEqual(entry);
    expect(findLibraryEntryByAlias([entry, spaced], "T_perm")).toEqual(spaced);
    expect(findLibraryEntryByAlias([entry, spaced], "Set")).toBeUndefined();
  });
  test("escapes user text", () => {
    expect(escapeHtml("<a>&")).toBe("&lt;a&gt;&amp;");
  });
});
