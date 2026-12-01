import { test } from "node:test";
import assert from "node:assert/strict";
import { keyByGpsSecond, keyComposite, reconcile, storeWithUniqueKey } from "../src/completeness.ts";
import { syntheticTrip, withSameSecondTwins } from "../src/synthetic.ts";

const source = withSameSecondTwins(syntheticTrip("CAR-001", 200));

test("the GPS-second key silently drops real readings", () => {
  const stored = storeWithUniqueKey(source, keyByGpsSecond);
  const report = reconcile(source, stored.values());
  assert.ok(report.missing.length > 0);
  assert.equal(report.status, "RED");
  // Nothing failed, nothing threw: the loss is visible only by comparing with the source.
  console.log(`GPS-second key: ${report.missing.length} of ${report.sourceCount} readings lost (${(report.missingRatio * 100).toFixed(1)}%)`);
});

test("the composite key keeps every reading", () => {
  const stored = storeWithUniqueKey(source, keyComposite);
  const report = reconcile(source, stored.values());
  assert.equal(report.missing.length, 0);
  assert.equal(report.status, "GREEN");
});

test("a true duplicate (same reading delivered twice) is still removed by the composite key", () => {
  const twice = [...source, source[10]];
  assert.equal(storeWithUniqueKey(twice, keyComposite).size, source.length);
});

test("the guard turns red just above 0.2% missing", () => {
  const n = 1000;
  const src = syntheticTrip("CAR-002", n);
  assert.equal(reconcile(src, src.slice(0, n - 2)).status, "GREEN"); // 0.2%
  assert.equal(reconcile(src, src.slice(0, n - 3)).status, "RED"); //   0.3%
});
