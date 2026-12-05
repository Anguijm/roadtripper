import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

// The address widget is Google's and needs the browser, so no test renders
// it; this guards the one option that decides which countries it offers.
describe("the address search (U56)", () => {
  it("takes places in the US and Japan", () => {
    const src = readFileSync("src/components/CityAutocomplete.tsx", "utf8");
    expect(src).toMatch(/componentRestrictions: \{ country: \["us", "jp"\] \}/);
  });
});
