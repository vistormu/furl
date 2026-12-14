import { describe, test, expect } from "bun:test";
import {
  greekLabel,
  diagnosticTitle,
  sameDismissedToken,
  completionEntries,
  findLibraryEntryByAlias,
  entryText,
  entrySource,
  referenceAlias,
  escapeHtml,
} from "../../src/ui/helpers.ts";
import { loadStickerLabels, saveStickerLabels } from "../../src/ui/workspace.ts";
import { createBanner } from "../../src/ui/undo.ts";
import type { SequenceErrorCode } from "../../src/domain/index.ts";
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
  test("keeps dismissal on edits to a token but not a replacement", () => {
    expect(sameDismissedToken(3, "$names", 3, "$name")).toBe(true);
    expect(sameDismissedToken(3, "$nam", 3, "$name")).toBe(true);
    expect(sameDismissedToken(3, "$other", 3, "$name")).toBe(false);
    expect(sameDismissedToken(4, "$name", 3, "$name")).toBe(false);
  });
  test("uses concise diagnostic titles", () => {
    const titles: Record<SequenceErrorCode | "blocked-move", string> = {
      "bad-character": "invalid character", "expected-name": "name required", "count-too-large": "count too large",
      "missing-operand": "missing operand", "wrong-close": "wrong delimiter", "missing-separator": "missing separator",
      "missing-close": "missing close", "unknown-primitive": "unknown move", "unexpected-count": "unexpected count",
      "text-too-long": "text too long", "nesting-limit": "nesting limit", "turn-limit": "turn limit",
      "work-limit": "complexity limit", "too-many-definitions": "too many locals", "too-many-bindings": "too many links",
      "unresolved-name": "unknown name", "duplicate-name": "duplicate name", "invalid-name": "invalid name",
      "reference-cycle": "reference cycle", "missing-library-entry": "missing entry", "blocked-move": "blocked move",
      "duplicate-separator": "extra separator", "ambiguous-reference": "ambiguous name",
    };
    for (const [code, title] of Object.entries(titles)) expect(diagnosticTitle(code)).toBe(title);
    expect(diagnosticTitle("unresolved-name")).toBe("unknown name");
    expect(diagnosticTitle("missing-library-entry")).toBe("missing entry");
    expect(diagnosticTitle("unknown-code")).toBe("invalid sequence");
  });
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
    expect(referenceAlias("1a")).toBe("1a");
    expect(referenceAlias("2-gen")).toBe("2-gen");
    expect(referenceAlias("1")).toBe("1");
    expect(referenceAlias("3×3 setup")).toBe("3_3_setup");
    expect(referenceAlias("sune-left")).toBe("sune-left");
    expect(referenceAlias("")).toBe("sequence_");
    expect(referenceAlias("!!!")).toBe("sequence____");
  });
  test("resolves library entries by exact name or sanitized alias", () => {
    const spaced: Entry = { ...entry, id: "spaced", name: "T perm" };
    const kebab: Entry = { ...entry, id: "kebab", name: "sune-left" };
    const digit: Entry = { ...entry, id: "digit", name: "1a" };
    expect(findLibraryEntryByAlias([entry, spaced, kebab, digit], "Setup")).toEqual(entry);
    expect(findLibraryEntryByAlias([entry, spaced, kebab, digit], "T_perm")).toEqual(spaced);
    expect(findLibraryEntryByAlias([entry, spaced, kebab, digit], "sune-left")).toEqual(kebab);
    expect(findLibraryEntryByAlias([entry, spaced, kebab, digit], "1a")).toEqual(digit);
    expect(findLibraryEntryByAlias([entry, spaced, kebab, digit], "Set")).toBeUndefined();
  });
  test("escapes user text", () => {
    expect(escapeHtml("<a>&")).toBe("&lt;a&gt;&amp;");
  });
});

describe("generic notice banner", () => {
  function fakeSlot() {
    const makeEl = (tag: string) => {
      const attrs = new Map<string, string>();
      const el: any = {
        tagName: tag.toUpperCase(),
        className: "",
        dataset: {} as Record<string, string>,
        textContent: "",
        children: [] as any[],
        onclick: null as (() => void) | null,
        setAttribute(k: string, v: string) { attrs.set(k, v); },
        getAttribute(k: string) { return attrs.get(k) ?? null; },
        append(...nodes: any[]) { this.children.push(...nodes); },
        replaceChildren(...nodes: any[]) { this.children = [...nodes]; },
      };
      return el;
    };
    const prevDoc = (globalThis as any).document;
    const prevWin = (globalThis as any).window;
    (globalThis as any).document = { createElement: makeEl };
    (globalThis as any).window = { setTimeout: globalThis.setTimeout };
    return {
      slot: makeEl("div"),
      restore() {
        (globalThis as any).document = prevDoc;
        (globalThis as any).window = prevWin;
      },
    };
  }

  test("renders error, warn, and undo banners with proper roles, prefixes, dismiss, and clearNotices", () => {
    const { slot, restore } = fakeSlot();
    try {
      const banner = createBanner(slot);
      banner.error("something broke");
      expect(slot.children).toHaveLength(1);
      expect(slot.children[0].dataset.kind).toBe("error");
      expect(slot.children[0].getAttribute("role")).toBe("alert");
      expect(slot.children[0].children[0].textContent).toBe("■ something broke");
      // dismiss button clears the error
      slot.children[0].children[1].onclick();
      expect(slot.children).toHaveLength(0);

      banner.warn("careful");
      expect(slot.children[0].dataset.kind).toBe("warn");
      expect(slot.children[0].children[0].textContent).toBe("▲ careful");
      banner.clearNotices();
      expect(slot.children).toHaveLength(0);

      let undone = false;
      banner.undo("workspace deleted", () => { undone = true; });
      expect(slot.children[0].dataset.kind).toBe("undo");
      // clearNotices preserves active undo banners across navigation
      banner.clearNotices();
      expect(slot.children).toHaveLength(1);
      slot.children[0].children[1].onclick();
      expect(undone).toBe(true);
      expect(slot.children).toHaveLength(0);
    } finally {
      restore();
    }
  });
});

describe("sticker label persistence", () => {
  const memory = () => {
    const m = new Map<string, string>();
    return {getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m};
  };
  test("round-trips labels per workspace without leaking", () => {
    const s = memory();
    saveStickerLabels("w1", new Map([["a/U", "α"]]), s);
    saveStickerLabels("w2", new Map([["b/R", "β"]]), s);
    expect([...loadStickerLabels("w1", s)]).toEqual([["a/U", "α"]]);
    expect([...loadStickerLabels("w2", s)]).toEqual([["b/R", "β"]]);
    expect(loadStickerLabels("w3", s).size).toBe(0);
  });
  test("removes the key when emptied", () => {
    const s = memory();
    saveStickerLabels("w1", new Map([["a/U", "α"]]), s);
    saveStickerLabels("w1", new Map(), s);
    expect(s.m.size).toBe(0);
    expect(loadStickerLabels("w1", s).size).toBe(0);
  });
  test("ignores corrupt storage", () => {
    expect(loadStickerLabels("w1", {getItem: () => "{nope"}).size).toBe(0);
  });
  test("a throwing localStorage getter does not abort load or save", () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {configurable: true, get() { throw new Error("denied"); }});
    try {
      expect(loadStickerLabels("wg-fresh").size).toBe(0);
      saveStickerLabels("wg", new Map([["a/U", "δ"]]));
      expect(loadStickerLabels("wg").get("a/U")).toBe("δ");
      saveStickerLabels("wg", new Map());
      expect(loadStickerLabels("wg").size).toBe(0);
    } finally {
      if (saved) Object.defineProperty(globalThis, "localStorage", saved);
      else Reflect.deleteProperty(globalThis, "localStorage");
    }
  });
  test("storage that throws on every access falls back to memory", () => {
    const broken = {getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("full"); }, removeItem: () => { throw new Error("denied"); }};
    saveStickerLabels("wm", new Map([["a/U", "γ"]]), broken);
    expect(loadStickerLabels("wm", broken).get("a/U")).toBe("γ");
    saveStickerLabels("wm", new Map(), broken);
    expect(loadStickerLabels("wm", broken).size).toBe(0);
  });
  test("readable storage that rejects writes keeps edits and cleared labels", () => {
    const s = memory();
    saveStickerLabels("wr", new Map([["a/U", "α"]]), s);
    const readOnly = {getItem: s.getItem, setItem: () => { throw new Error("quota"); }, removeItem: () => { throw new Error("denied"); }};
    saveStickerLabels("wr", new Map([["a/U", "β"], ["b/R", "γ"]]), readOnly);
    expect([...loadStickerLabels("wr", readOnly)]).toEqual([["a/U", "β"], ["b/R", "γ"]]);
    saveStickerLabels("wr", new Map(), readOnly);
    expect(loadStickerLabels("wr", readOnly).size).toBe(0); // the stale stored value does not come back
    saveStickerLabels("wr", new Map([["c/L", "δ"]]), s); // a later successful write is authoritative again
    expect([...loadStickerLabels("wr", s)]).toEqual([["c/L", "δ"]]);
  });
});
