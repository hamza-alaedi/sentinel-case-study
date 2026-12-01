import { test } from "node:test";
import assert from "node:assert/strict";
import { gradeTrack, validate } from "../src/validator.ts";
import { syntheticTrip } from "../src/synthetic.ts";
import type { Reading } from "../src/types.ts";

const trip = syntheticTrip();
const [a, b] = trip;

test("a clean synthetic trip is fully TRUSTED", () => {
  const graded = gradeTrack(trip);
  assert.equal(graded.filter((r) => r.grade !== "TRUSTED").length, 0, JSON.stringify(graded.find((r) => r.grade !== "TRUSTED")));
});

test("null island and broken coordinates are rejected", () => {
  assert.deepEqual(validate({ ...a, lat: 0, lon: 0 }, undefined).reasons, ["NULL_ISLAND"]);
  assert.equal(validate({ ...a, lat: Number.NaN }, undefined).grade, "REJECTED");
  assert.equal(validate({ ...a, lat: 123 }, undefined).grade, "REJECTED");
});

test("outside the operating region is doubted, not dropped", () => {
  const v = validate({ ...a, lat: 40.7, lon: -74 }, undefined);
  assert.equal(v.grade, "DEGRADED");
  assert.deepEqual(v.reasons, ["OUTSIDE_REGION"]);
});

test("a fix from the future is rejected; a late fix is only degraded", () => {
  assert.ok(validate({ ...a, gpsTime: a.receivedTime + 10 * 60_000 }, undefined).reasons.includes("FUTURE_FIX"));
  const late = validate({ ...a, receivedTime: a.gpsTime + 30 * 60_000 }, undefined);
  assert.equal(late.grade, "DEGRADED");
  assert.deepEqual(late.reasons, ["STALE_FIX"]);
});

test("a teleport is rejected", () => {
  const jump: Reading = { ...b, lat: a.lat + 0.5 }; // ~55 km in 15 s
  const v = validate(jump, a);
  assert.equal(v.grade, "REJECTED");
  assert.ok(v.reasons.includes("IMPLIED_SPEED_IMPOSSIBLE"));
});

test("two-clock rule: a late-delivered reading is not called impossible", () => {
  // The device clock says 2 s passed for ~360 m (impossible on that clock alone),
  // but the server received it 15 s after the previous one, which is possible: trust the reading.
  const buffered: Reading = { ...b, gpsTime: a.gpsTime + 2_000, receivedTime: a.receivedTime + 15_000 };
  assert.ok(!validate(buffered, a).reasons.includes("IMPLIED_SPEED_IMPOSSIBLE"));
});

test("time going backwards is rejected", () => {
  assert.ok(validate({ ...b, gpsTime: a.gpsTime - 1_000 }, a).reasons.includes("TIME_NOT_ADVANCING"));
});

test("impossible acceleration and impossible reported speed are rejected", () => {
  assert.ok(validate({ ...b, speedKmh: 0 }, a).reasons.includes("ACCELERATION_IMPOSSIBLE") === false); // 90 → 0 in 15 s is hard braking, possible
  assert.ok(validate({ ...b, speedKmh: 250, gpsTime: a.gpsTime + 3_000 }, { ...a, speedKmh: 20 }).reasons.includes("ACCELERATION_IMPOSSIBLE"));
  assert.ok(validate({ ...b, speedKmh: 400 }, a).reasons.includes("REPORTED_SPEED_IMPOSSIBLE"));
});

test("heading pointing away from the direction of travel is degraded", () => {
  const v = validate({ ...b, headingDeg: 225 }, a);
  assert.deepEqual(v.reasons, ["HEADING_DISAGREES_WITH_TRAVEL"]);
  assert.equal(v.grade, "DEGRADED");
});

test("a parked car that 'moves' is flagged", () => {
  const parkedA = { ...a, ignition: false, speedKmh: 0 };
  const parkedB = { ...b, ignition: false, speedKmh: 0 };
  assert.ok(validate(parkedB, parkedA).reasons.includes("PARKED_BUT_MOVED"));
});

test("a high speed with no change of position is flagged", () => {
  const still: Reading = { ...b, lat: a.lat, lon: a.lon, speedKmh: 120 };
  assert.ok(validate(still, { ...a, speedKmh: 118 }).reasons.includes("SPEED_CONTRADICTS_POSITION"));
});

test("a rejected jump does not poison the next comparison", () => {
  const withJump = [...trip.slice(0, 3), { ...trip[3], lat: trip[3].lat + 0.5 }, ...trip.slice(4, 8)];
  const graded = gradeTrack(withJump);
  assert.equal(graded[3].grade, "REJECTED");
  assert.equal(graded[4].grade, "TRUSTED");
});
