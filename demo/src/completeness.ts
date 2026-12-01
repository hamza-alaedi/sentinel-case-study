import type { Reading } from "./types.ts";

export type KeyFn = (r: Reading) => string;

/** The original key: one reading per device per GPS second. Looks harmless; it is not. */
export const keyByGpsSecond: KeyFn = (r) => `${r.deviceId}|${Math.floor(r.gpsTime / 1000)}`;

/** The fixed key: device + both clocks + position. Two different readings never collide. */
export const keyComposite: KeyFn = (r) =>
  `${r.deviceId}|${r.gpsTime}|${r.receivedTime}|${r.lat.toFixed(6)}|${r.lon.toFixed(6)}`;

/** Store readings the way a database with a unique key would: the first row wins, later duplicates are dropped. */
export function storeWithUniqueKey(readings: Reading[], key: KeyFn): Map<string, Reading> {
  const table = new Map<string, Reading>();
  for (const r of readings) if (!table.has(key(r))) table.set(key(r), r);
  return table;
}

export interface CompletenessReport {
  sourceCount: number;
  storedCount: number;
  missing: Reading[];
  missingRatio: number;
  status: "GREEN" | "RED";
}

/**
 * Compare what the provider holds with what we stored, matched by the composite key.
 * RED above `redAbove` (default 0.2%) — the guard that would have caught the GPS-second bug on its first night.
 */
export function reconcile(source: Reading[], stored: Iterable<Reading>, redAbove = 0.002): CompletenessReport {
  const have = new Set<string>();
  let storedCount = 0;
  for (const r of stored) {
    have.add(keyComposite(r));
    storedCount++;
  }
  const missing = source.filter((r) => !have.has(keyComposite(r)));
  const missingRatio = source.length ? missing.length / source.length : 0;
  return { sourceCount: source.length, storedCount, missing, missingRatio, status: missingRatio > redAbove ? "RED" : "GREEN" };
}
