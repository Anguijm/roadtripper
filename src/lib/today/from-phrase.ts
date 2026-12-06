/**
 * Where the /today page counts from, after "From" (U56 J4b critic, rule 1).
 * Pure: the label, the snapped town and the towns' own radii in.
 *
 * Before it, a point with no typed name read "From Tokyo, 10 km from Tokyo":
 * the label falls back to the snapped town's name, and the distance clause
 * named it again. And Tokyo Station is 10 km from the atlas's Tokyo point,
 * inside the 25 km the atlas gives a metro as its own. Now:
 *   - a typed name keeps its distance clause past the 3 km of the "Near
 *     <city>" label: "Shinjuku, 10 km from Tokyo" (unchanged);
 *   - the town's own name inside the town's own radius stands alone: "Tokyo";
 *   - the town's own name beyond it is a spot: "a spot 40 km from Amarillo".
 */
import { NEAR_THRESHOLD_KM } from "@/lib/geo/locate";
import { distanceWords, unitFor } from "@/lib/plan/units";

export interface FromHere {
  city: { id: string; name: string; country: string };
  distanceKm: number;
}

export function fromPhrase(label: string, here: FromHere | null, radiiKm: ReadonlyMap<string, number>): string {
  if (!here || here.distanceKm <= NEAR_THRESHOLD_KM) return label;
  const far = `${distanceWords(here.distanceKm, unitFor(here.city.country))} from ${here.city.name}`;
  if (label !== here.city.name) return `${label}, ${far}`;
  // A town with no radius in the atlas is a town only as far as the 3 km above.
  const ownKm = radiiKm.get(here.city.id) ?? NEAR_THRESHOLD_KM;
  return here.distanceKm <= ownKm ? label : `a spot ${far}`;
}
