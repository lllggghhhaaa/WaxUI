import { describe, expect, it } from "vitest";
import { compareIcons, createIconSet, formatData, formatNames, markupOf, parseData } from "../icons/iconFiles";

function svg(content: string, viewBox = "0 0 24 24"): string {
    return `<!-- @license lucide-static - ISC -->
<svg
  class="lucide"
  width="24"
  height="24"
  viewBox="${viewBox}"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  ${content}
</svg>
`;
}

function iconSet(icons: Record<string, string>, current = Object.keys(icons)) {
    const svgs = new Map(Object.entries(icons).map(([name, d]) => [name, svg(`<path d="${d}" />`)]));
    return createIconSet("1.0.0", svgs, new Set(current));
}

describe("markupOf", () => {
    it("puts the shapes on one line", () => {
        expect(markupOf("a", svg('<path d="M1 2" />\r\n  <circle\n    cx="1"\n    cy="2"\n    r="3"\n  />'))).toBe(
            '<path d="M1 2"/><circle cx="1" cy="2" r="3"/>',
        );
    });

    it.each([
        "<script>alert(1)</script>",
        '<path d="M1 2" onload="alert(1)" />',
        '<path d="M1 2" fill="url(https://example.com)" />',
        "",
    ])("rejects %j", content => {
        expect(() => markupOf("a", svg(content))).toThrow('"a"');
    });

    it("rejects an icon on another grid", () => {
        expect(() => markupOf("a", svg('<path d="M1 2" />', "0 0 32 32"))).toThrow("viewBox");
    });
});

describe("createIconSet", () => {
    it("points an older name to the current icon with the same drawing", () => {
        expect([...iconSet({ home: "M1 1", house: "M1 1" }, ["house"]).renamed]).toEqual([["home", "house"]]);
    });

    it("rejects an older name without a match and a current name without a file", () => {
        expect(() => iconSet({ home: "M1 1", house: "M2 2" }, ["house"])).toThrow('"home"');
        expect(() => iconSet({ house: "M1 1" }, ["house", "tree"])).toThrow("tree");
    });
});

describe("generated files", () => {
    it("reads its own data back, also with CRLF", () => {
        const icons = iconSet({ home: "M1 1", house: "M1 1", "trash-2": "M2 2" }, ["house", "trash-2"]);
        expect(parseData(formatData(icons))).toEqual(icons);
        expect(parseData(formatData(icons).replace(/\n/g, "\r\n"))).toEqual(icons);
    });

    it("has constants for current names only", () => {
        const names = formatNames(iconSet({ home: "M1 1", house: "M1 1", "trash-2": "M2 2" }, ["house", "trash-2"]));
        expect(names).toContain('public const string House = "house";');
        expect(names).toContain('public const string Trash2 = "trash-2";');
        expect(names).not.toContain('"home"');
    });

    it("rejects names that become the same constant", () => {
        expect(() => formatNames(iconSet({ "a-1": "M1 1", a1: "M2 2" }))).toThrow("A1");
    });
});

it("compareIcons sorts out what an update changes", () => {
    const before = iconSet({ gone: "M0 0", home: "M1 1", same: "M2 2", star: "M3 3" });
    const after = iconSet({ home: "M1 1", house: "M1 1", same: "M2 2", star: "M4 4" }, ["house", "same", "star"]);
    expect(compareIcons(before, after)).toEqual({
        added: ["house"],
        renamed: [["home", "house"]],
        removed: ["gone"],
        redrawn: ["star"],
    });
});
