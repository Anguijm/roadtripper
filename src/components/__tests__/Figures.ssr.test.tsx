import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import Figures from "@/components/Figures";

/** A figure and its unit stay on one line (U28); km since trips abroad read km (John, 2026-11-15). */
describe("Figures", () => {
  it("keeps 800 km, 497 mi, 8 h and 3 min each on one line, digits in mono", () => {
    const html = renderToString(<Figures text="800 km · 8 h 3 min on the road, 497 mi" />).replace(/<!-- -->/g, "");
    for (const [n, unit] of [["800", "km"], ["8", "h"], ["3", "min"], ["497", "mi"]]) {
      expect(html).toMatch(new RegExp(`<span class="whitespace-nowrap">(· )?<span class="num">${n}</span> ${unit}</span>`));
    }
  });

  // U56 J4b: a day's end in Japan reads "near Kawagoe, Mie (川越町)".
  it("sets Japanese inside a sentence in its own lang=ja span", () => {
    const html = renderToString(<Figures text="Two days, with a night near Kawagoe, Mie (川越町)" />).replace(/<!-- -->/g, "");
    expect(html).toBe('Two days, with a night near Kawagoe, Mie (<span lang="ja">川越町</span>)');
  });

  it("keeps a run with an ideographic space whole, and figures beside it in mono", () => {
    const html = renderToString(<Figures text="Day 1 · Tokyo to near 道の駅　あやま · 4 h" />).replace(/<!-- -->/g, "");
    expect(html).toContain('<span lang="ja">道の駅　あやま</span>');
    expect(html).toContain('<span class="num">1</span>');
    expect(html).toMatch(/<span class="whitespace-nowrap">· <span class="num">4<\/span> h<\/span>/);
  });

  it("renders a sentence with no Japanese exactly as before, with no lang span", () => {
    const html = renderToString(<Figures text="Day 2 · near Snyder to Lubbock · 1 h 8 min" />);
    expect(html).not.toContain("lang=");
    expect(html.match(/<span/g)?.length).toBe(5);
  });
});
