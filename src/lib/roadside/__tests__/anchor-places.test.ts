import { describe, it, expect } from "vitest";
import { roadsideAnchorWithPlaces, pointsAlong, FAR_KM, type RoadTown } from "@/lib/roadside/anchor";

// U56 J4b critic, rule 1: a stop 220 km beyond Yokohama read "past Yokohama";
// the backlog's "Past Toronto" (U54) is the same fault. A road due east along
// the equator makes km along the road equal to km from the start
// (1 degree of longitude is 111.2 km there).
const KM = 1 / 111.195;
const at = (km: number) => ({ lat: 0, lng: km * KM });
const town = (name: string, km: number): RoadTown => ({ name, ...at(km), alongKm: km });
const stop = (km: number, offKm = 0) => ({ lat: offKm * KM, lng: km * KM, alongKm: km });

const towns = [town("Tokyo", 0), town("Yokohama", 35), town("Kyoto", 454)];
const places = [town("Odawara, Kanagawa (小田原市)", 72), town("Kakegawa, Shizuoka (掛川市)", 210)];

describe("the town a stop is in or past, with the listed towns", () => {
  it("is a trip town the stop is in, first", () => {
    expect(roadsideAnchorWithPlaces(stop(37), towns, places)).toEqual({ name: "Yokohama", near: true });
  });

  it("is a listed town the stop is in, where no trip town is near", () => {
    expect(roadsideAnchorWithPlaces(stop(71), towns, places)).toEqual({ name: "Odawara, Kanagawa (小田原市)", near: true });
  });

  it("is the trip town behind, within FAR_KM", () => {
    // 15 km past Yokohama, 22 km short of Odawara: in neither.
    expect(roadsideAnchorWithPlaces(stop(50), towns, places)).toEqual({ name: "Yokohama", near: false });
    expect(roadsideAnchorWithPlaces(stop(35 + FAR_KM), [towns[0], towns[1]], [])).toEqual({ name: "Yokohama", near: false });
  });

  it("is the listed town behind, when the trip town is farther than FAR_KM", () => {
    expect(roadsideAnchorWithPlaces(stop(72 + 20), towns, places)).toEqual({ name: "Odawara, Kanagawa (小田原市)", near: false });
  });

  it("is none at all, rather than a town far behind: '258 km along the road'", () => {
    expect(roadsideAnchorWithPlaces(stop(258), towns, places)).toBeNull();
  });

  it("is none on a stretch with no listed town (Toronto to Montreal)", () => {
    expect(roadsideAnchorWithPlaces(stop(300), [town("Toronto", 0), town("Montreal", 540)], [])).toBeNull();
  });

  it("does not say 'in' a listed town the stop is more than 10 km from", () => {
    // 8 km past Odawara and 12 km off the road: 14 km from it, so past it, not in it.
    expect(roadsideAnchorWithPlaces(stop(80, 12), towns, places)).toEqual({ name: "Odawara, Kanagawa (小田原市)", near: false });
  });
});

describe("the listed towns on the road", () => {
  it("are placed along the road in order, and a town 20 km off it is left out", () => {
    const route = [at(0), at(100)];
    const got = pointsAlong(route, [{ name: "B", ...at(80) }, { name: "A", ...at(20) }, { name: "Off", lat: 20 * KM, lng: 50 * KM }]);
    expect(got.map((p) => p.name)).toEqual(["A", "B"]);
    expect(got[0].alongKm).toBeCloseTo(20, 0);
  });
});
