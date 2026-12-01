import type { Reading } from "./types.ts";

/** Small deterministic random generator (mulberry32), so every test run sees the same synthetic fleet. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const START = Date.UTC(2026, 10, 1, 6, 0, 0); // 1 Nov 2026 06:00 UTC — synthetic

/**
 * A synthetic car driving north-east at a steady ~90 km/h, one reading every 15 s.
 * Nothing here comes from a real vehicle.
 */
export function syntheticTrip(deviceId = "CAR-001", n = 40, seed = 7): Reading[] {
  const rand = rng(seed);
  const stepDeg = (90 / 3600) * 15 / 111; // ~90 km/h for 15 s, in degrees (approx.)
  const out: Reading[] = [];
  for (let i = 0; i < n; i++) {
    const gpsTime = START + i * 15_000;
    out.push({
      deviceId,
      gpsTime,
      receivedTime: gpsTime + 2_000 + Math.floor(rand() * 3_000),
      lat: 25.1 + i * stepDeg * Math.SQRT1_2,
      lon: 55.2 + i * stepDeg * Math.SQRT1_2,
      speedKmh: 88 + Math.round(rand() * 4),
      headingDeg: 45,
      ignition: true,
    });
  }
  return out;
}

/**
 * Readings that land in the same GPS second as an existing one: a tracker re-sending a corrected fix,
 * or two fixes inside one second. Real, different readings — exactly what the GPS-second key throws away.
 */
export function withSameSecondTwins(trip: Reading[], every = 5): Reading[] {
  const out: Reading[] = [];
  trip.forEach((r, i) => {
    out.push(r);
    if (i % every === 0) {
      out.push({ ...r, gpsTime: r.gpsTime + 400, receivedTime: r.receivedTime + 900, lat: r.lat + 0.00008, lon: r.lon + 0.00008 });
    }
  });
  return out;
}
