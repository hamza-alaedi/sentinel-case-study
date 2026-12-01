import { angleBetween, bearingDeg, distanceMetres } from "./geo.ts";
import type { Limits, Reading, Reason, Verdict } from "./types.ts";

/** Reasons that make a reading unusable. Everything else only lowers trust. */
const HARD: ReadonlySet<Reason> = new Set<Reason>([
  "INVALID_COORDINATES",
  "NULL_ISLAND",
  "FUTURE_FIX",
  "TIME_NOT_ADVANCING",
  "IMPLIED_SPEED_IMPOSSIBLE",
  "ACCELERATION_IMPOSSIBLE",
  "REPORTED_SPEED_IMPOSSIBLE",
]);

export const DEFAULT_LIMITS: Limits = {
  // A box around the UAE and its borders; outside it a reading is doubted, not dropped.
  region: { minLat: 22.5, maxLat: 26.5, minLon: 51.0, maxLon: 56.6 },
  maxSpeedKmh: 260,
  maxAccelKmhPerS: 20,
  maxFixAgeMs: 10 * 60_000,
  futureToleranceMs: 2 * 60_000,
  stillMetres: 30,
  headingToleranceDeg: 60,
};

/** km/h needed to cover `metres` in `ms`; Infinity when no time passed. */
function speedNeeded(metres: number, ms: number): number {
  return ms > 0 ? metres / 1000 / (ms / 3_600_000) : metres > 0 ? Infinity : 0;
}

/**
 * Grade one reading against the previous trusted reading of the same device.
 * Pure: no I/O, no clock, no state, so every decision can be replayed and tested.
 */
export function validate(r: Reading, prev: Reading | undefined, limits: Limits = DEFAULT_LIMITS): Verdict {
  const reasons: Reason[] = [];
  const add = (reason: Reason) => reasons.push(reason);

  // 1–3. Where is it?
  const coordsValid =
    Number.isFinite(r.lat) && Number.isFinite(r.lon) && Math.abs(r.lat) <= 90 && Math.abs(r.lon) <= 180;
  if (!coordsValid) add("INVALID_COORDINATES");
  else if (Math.abs(r.lat) < 1e-6 && Math.abs(r.lon) < 1e-6) add("NULL_ISLAND");
  else {
    const { minLat, maxLat, minLon, maxLon } = limits.region;
    if (r.lat < minLat || r.lat > maxLat || r.lon < minLon || r.lon > maxLon) add("OUTSIDE_REGION");
  }

  // 4–5. When was it?
  if (r.gpsTime > r.receivedTime + limits.futureToleranceMs) add("FUTURE_FIX");
  else if (r.receivedTime - r.gpsTime > limits.maxFixAgeMs) add("STALE_FIX");

  // 9. Is the reported speed physically possible?
  if (r.speedKmh < 0 || r.speedKmh > limits.maxSpeedKmh) add("REPORTED_SPEED_IMPOSSIBLE");

  if (prev && coordsValid) {
    const dtGps = r.gpsTime - prev.gpsTime;
    const dtRecv = r.receivedTime - prev.receivedTime;
    const metres = distanceMetres(prev.lat, prev.lon, r.lat, r.lon);

    // 6. The device clock must move forward.
    if (dtGps <= 0) add("TIME_NOT_ADVANCING");

    // 7. Two-clock rule: a jump is impossible only if it is impossible on BOTH clocks.
    // Devices buffer and deliver late, so one clock alone rejects good readings.
    const impossibleOnGps = speedNeeded(metres, dtGps) > limits.maxSpeedKmh;
    const impossibleOnRecv = speedNeeded(metres, dtRecv) > limits.maxSpeedKmh;
    if (impossibleOnGps && impossibleOnRecv) add("IMPLIED_SPEED_IMPOSSIBLE");

    if (dtGps > 0) {
      // 8. Speed cannot change faster than a car can accelerate or brake.
      const accel = Math.abs(r.speedKmh - prev.speedKmh) / (dtGps / 1000);
      if (accel > limits.maxAccelKmhPerS) add("ACCELERATION_IMPOSSIBLE");

      const moved = metres > limits.stillMetres;

      // 10. When the car really travels, its heading should roughly point the way it went.
      if (moved && r.speedKmh >= 15) {
        const travel = bearingDeg(prev.lat, prev.lon, r.lat, r.lon);
        if (angleBetween(travel, r.headingDeg) > limits.headingToleranceDeg) add("HEADING_DISAGREES_WITH_TRAVEL");
      }

      // 11. Ignition off and speed zero on both readings, yet the position jumped.
      if (moved && !r.ignition && !prev.ignition && r.speedKmh === 0 && prev.speedKmh === 0) add("PARKED_BUT_MOVED");

      // 12. A high speed while the position has not changed for a while.
      if (!moved && r.speedKmh >= 30 && dtGps >= 10_000) add("SPEED_CONTRADICTS_POSITION");
    }
  }

  const grade = reasons.some((x) => HARD.has(x)) ? "REJECTED" : reasons.length ? "DEGRADED" : "TRUSTED";
  return { grade, reasons };
}

/**
 * Grade a device's readings in time order. Only TRUSTED and DEGRADED readings become the "previous" reading,
 * so one rejected jump cannot poison the next comparison.
 */
export function gradeTrack(readings: Reading[], limits: Limits = DEFAULT_LIMITS): Array<Reading & Verdict> {
  let prev: Reading | undefined;
  return [...readings]
    .sort((a, b) => a.gpsTime - b.gpsTime || a.receivedTime - b.receivedTime)
    .map((r) => {
      const v = validate(r, prev, limits);
      if (v.grade !== "REJECTED") prev = r;
      return { ...r, ...v };
    });
}
