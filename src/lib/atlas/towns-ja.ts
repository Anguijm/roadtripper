/**
 * The Japanese name of an atlas town in Japan (U56 J4b): 横浜市 for
 * "yokohama". From OpenStreetMap through `scripts/build-towns-ja.mjs`, which
 * says why not the registry's `vernacularName`. Null for every other town,
 * and for a Japan town the build found no match for.
 *
 * Isomorphic on purpose (no `server-only`, unlike the rest of src/lib/atlas):
 * the town cards are client components, and the file is a few dozen bytes.
 */
import TOWNS_JA from "./towns-ja.json";

const NAMES: Readonly<Record<string, string>> = TOWNS_JA;

export function townNameJa(cityId: string): string | null {
  return Object.prototype.hasOwnProperty.call(NAMES, cityId) ? NAMES[cityId] : null;
}
