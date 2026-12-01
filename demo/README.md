# Demo — GPS validation and a completeness check

A clean-room, dependency-free re-implementation of two ideas from Sentinel, written for this case study.
All data is synthetic (`src/synthetic.ts`); nothing comes from a real vehicle, customer or company system.

```bash
node --test     # Node 22.6+ runs the TypeScript directly; no install, no dependencies
```

## 1. Grade every reading (`src/validator.ts`)

`validate(reading, previous)` is a pure function: same input, same verdict, no clock, no I/O. It returns a grade and
the reasons behind it.

| # | Check | Effect |
|---|---|---|
| 1 | Coordinates are numbers inside the globe | REJECTED |
| 2 | Not (0, 0) — "null island" | REJECTED |
| 3 | Inside the operating region | DEGRADED |
| 4 | Fix is not from the future | REJECTED |
| 5 | Fix is not stale on arrival | DEGRADED |
| 6 | Device clock moves forward | REJECTED |
| 7 | The jump from the previous reading is possible — on **either** clock | REJECTED |
| 8 | Speed changes no faster than a car can accelerate or brake | REJECTED |
| 9 | Reported speed is physically possible | REJECTED |
| 10 | Heading points roughly the way the car actually travelled | DEGRADED |
| 11 | A parked car (ignition off, speed 0) did not "move" | DEGRADED |
| 12 | A high reported speed comes with a change of position | DEGRADED |

**The two-clock rule (check 7).** Trackers buffer readings and deliver them late. Judged on the device clock alone, a
late burst looks like a teleport; judged on the received clock alone, a real teleport can hide inside a delay. A
jump is called impossible only when it is impossible on both clocks.

`gradeTrack` grades a device's readings in order and compares each one only with the last reading that was not
rejected, so one bad jump does not poison the next comparison.

## 2. Audit yourself against the source (`src/completeness.ts`)

The bug this reproduces: readings were stored with a unique key of *one reading per device per GPS second*. Trackers
sometimes send two different readings inside the same second, and the database quietly kept the first. Nothing
failed and nothing logged an error.

```
GPS-second key: 40 of 240 readings lost (16.7%)      ← synthetic data, printed by the test
```

`reconcile(source, stored)` compares what the provider holds with what was stored, using a composite key (device +
both clocks + position) that never merges two different readings but still removes a true duplicate. Above 0.2%
missing it reports RED — the guard that now runs every night in production.
