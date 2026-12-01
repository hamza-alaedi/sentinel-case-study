# Design decisions

Each entry: the decision, why, and what it cost.

## 1. Grade every reading before anything uses it
**Decision.** No event, score or map uses a raw GPS reading. Each reading is graded TRUSTED, DEGRADED or REJECTED by
pure functions in the domain package, and the reasons are stored with it.
**Why.** Provider data was partly unreliable (implausible jumps, stale fixes, parked cars "moving"). If a bad reading
can raise an alert, every alert is suspect.
**Cost.** One more step on the hot path, and rules that must be tuned against real fleets. Kept cheap by making the
checks pure and local to the previous reading.

## 2. Verify before send, and say why
**Decision.** An event becomes a message only after independent evidence agrees (road-matched speed limits, police
fines, ERP contracts, the provider's own record). It is gated PAGE (send now), HOLD (look again) or RECORD (keep, do
not send). Every message carries a short "why".
**Why.** Accuracy, not volume, is what makes people act on alerts. Measured result: 91.2% of sent alerts right vs
71.3% for the provider's.
**Cost.** Some true events arrive minutes later because they wait for evidence.

## 3. Two clocks, not one
**Decision.** Each reading has a device (GPS) time and a received time. A movement is impossible only if it is
impossible on both clocks.
**Why.** Devices buffer and deliver late; judging by one clock rejected good readings and accepted bad ones.

## 4. Audit yourself against the source
**Decision.** Every night, walk the provider's record of the day in half-hour windows, restore what never reached us,
and turn red above 0.2% missing.
**Why.** A unique key of "one reading per device per GPS second" silently dropped readings that shared a second.
Nothing failed and nothing logged an error; only a comparison with the source showed ~10% missing in November.
The key now includes both clocks and the position. The demo in this repo reproduces the bug and the fix.

## 5. Tenant isolation where it cannot be forgotten
**Decision.** Tenant scoping lives in the data client, not in each query. Unscoped queries throw in production, and a
schema-reading test fails the build if a tenant-owned model is neither scoped nor on a written allow-list.
**Why.** "Remember to filter by organisation" fails eventually. A build that refuses to pass does not.

## 6. Switches before deploys
**Decision.** Every sender and rule has a named switch: off, trial (internal only) or live.
**Why.** A new rule runs silently against real data first; it reaches people only after its output has been checked.
The same mechanism keeps every AI feature off until it is proven and funded.

## 7. Never invent a number
**Decision.** When a source stops or is incomplete, the screen says "unknown since <date>", never zero.
**Why.** When the ERP feed stopped in October 2026, a zero would have made cars look idle and rentals look lost.
Unknown is honest; zero is a claim.
