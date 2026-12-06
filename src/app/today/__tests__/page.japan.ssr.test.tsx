import { describe, it, expect, vi } from "vitest";
import { renderToString } from "react-dom/server";

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams("lat=35.68&lng=139.76&hours=4"),
}));
vi.mock("@/app/actions/snapOrigin", () => ({
  snapOriginAction: vi.fn(),
}));

import TodayPage from "@/app/today/page";

const render = async (params: Record<string, string>) =>
  renderToString(await TodayPage({ searchParams: Promise.resolve(params) })).replace(/<!-- -->/g, "");

// U56 J4b, from central Tokyo (Tokyo Station, 10 km from the atlas's Tokyo
// point, inside the 25 km a metro is given as its own).
describe("the today screen in Japan", () => {
  it("shows a town's Japanese after its name, lang=ja, and credits OpenStreetMap", async () => {
    const html = await render({ lat: "35.68", lng: "139.76", hours: "4" });
    expect(html).toMatch(/Yokohama<span lang="ja" data-name-ja="true" class="ml-1 text-base text-\[#8b949e\]">横浜市<\/span>/);
    expect(html).toContain("data-names-credit");
    expect(html).toContain("https://www.openstreetmap.org/copyright");
  });

  it("says 'From Tokyo.', not 'From Tokyo, 10 km from Tokyo.'", async () => {
    const html = await render({ lat: "35.68", lng: "139.76", hours: "4" });
    expect(html).toContain("From Tokyo. Drive times are one way.");
    expect(html).not.toContain("km from Tokyo");
  });
});

describe("the today screen in the US", () => {
  it("shows no Japanese and no OpenStreetMap credit", async () => {
    const html = await render({ lat: "35.2073", lng: "-101.8338", hours: "5" });
    expect(html).not.toContain("data-name-ja");
    expect(html).not.toContain("data-names-credit");
  });
});
