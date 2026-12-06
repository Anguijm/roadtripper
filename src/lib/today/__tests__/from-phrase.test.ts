import { describe, it, expect } from "vitest";
import { fromPhrase } from "@/lib/today/from-phrase";

// U56 J4b critic, rule 1: "From Tokyo, 10 km from Tokyo." named the town twice.
const radii = new Map([["tokyo", 25], ["amarillo", 15]]);
const tokyo = { id: "tokyo", name: "Tokyo", country: "Japan" };
const amarillo = { id: "amarillo", name: "Amarillo", country: "United States" };

describe("where the today page counts from", () => {
  it("is the town alone inside its own radius, when the label is its name", () => {
    expect(fromPhrase("Tokyo", { city: tokyo, distanceKm: 10.3 }, radii)).toBe("Tokyo");
  });

  it("is a spot beyond the town's own radius, said once", () => {
    expect(fromPhrase("Amarillo", { city: amarillo, distanceKm: 40 }, radii)).toBe("a spot 25 miles from Amarillo");
  });

  it("keeps a typed name's distance clause past 3 km, as before", () => {
    expect(fromPhrase("Shinjuku", { city: tokyo, distanceKm: 10.3 }, radii)).toBe("Shinjuku, 10 km from Tokyo");
  });

  it("adds nothing within 3 km, or with no town", () => {
    expect(fromPhrase("Shinjuku", { city: tokyo, distanceKm: 2.9 }, radii)).toBe("Shinjuku");
    expect(fromPhrase("your location", null, radii)).toBe("your location");
  });

  it("treats a town with no radius in the atlas as 3 km across", () => {
    expect(fromPhrase("Snyder", { city: { id: "snyder", name: "Snyder", country: "United States" }, distanceKm: 5 }, radii)).toBe("a spot 3 miles from Snyder");
  });
});
