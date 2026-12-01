/** One GPS reading as a tracker reports it. Times are epoch milliseconds. */
export interface Reading {
  deviceId: string;
  /** When the device says the fix was taken (device / GPS clock). */
  gpsTime: number;
  /** When the reading reached our server (received clock). */
  receivedTime: number;
  lat: number;
  lon: number;
  /** Speed reported by the device, km/h. */
  speedKmh: number;
  /** Heading reported by the device, degrees 0–359. */
  headingDeg: number;
  ignition: boolean;
}

export type Grade = "TRUSTED" | "DEGRADED" | "REJECTED";

export type Reason =
  | "INVALID_COORDINATES"
  | "NULL_ISLAND"
  | "OUTSIDE_REGION"
  | "FUTURE_FIX"
  | "STALE_FIX"
  | "TIME_NOT_ADVANCING"
  | "IMPLIED_SPEED_IMPOSSIBLE"
  | "ACCELERATION_IMPOSSIBLE"
  | "REPORTED_SPEED_IMPOSSIBLE"
  | "HEADING_DISAGREES_WITH_TRAVEL"
  | "PARKED_BUT_MOVED"
  | "SPEED_CONTRADICTS_POSITION";

export interface Verdict {
  grade: Grade;
  reasons: Reason[];
}

export interface Region {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

export interface Limits {
  region: Region;
  /** Highest believable vehicle speed, km/h. */
  maxSpeedKmh: number;
  /** Highest believable change of speed, km/h per second. */
  maxAccelKmhPerS: number;
  /** A fix older than this when it arrives is stale, ms. */
  maxFixAgeMs: number;
  /** Allowed clock skew before a fix counts as "from the future", ms. */
  futureToleranceMs: number;
  /** Below this distance a car counts as not moving, metres. */
  stillMetres: number;
  /** Heading may differ from direction of travel by this much, degrees. */
  headingToleranceDeg: number;
}
