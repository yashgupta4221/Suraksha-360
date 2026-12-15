import { describe, expect, it } from "vitest";
import { computeSafetyScore, scoreBand, type RiskFactors } from "./risk-engine";

const base: RiskFactors = {
  hour: 14,
  distanceRemainingMeters: 1000,
  totalDistanceMeters: 2000,
  elapsedSeconds: 600,
  expectedDurationSeconds: 1200,
  routeDeviationMeters: 0,
  unexpectedStopSeconds: 0,
  nearbySafeZoneCount: 3,
  nearbyPoliceOrHospital: true,
  communityReportsNearby: 0,
  isEscalated: false,
  isWeekend: false,
};

describe("computeSafetyScore", () => {
  it("is deterministic", () => {
    expect(computeSafetyScore(base)).toEqual(computeSafetyScore(base));
  });

  it("stays within 0-100", () => {
    const worst = computeSafetyScore({
      ...base, hour: 2, routeDeviationMeters: 2000, unexpectedStopSeconds: 3600,
      nearbySafeZoneCount: 0, nearbyPoliceOrHospital: false, communityReportsNearby: 20, isEscalated: true,
    });
    const best = computeSafetyScore(base);
    for (const r of [worst, best]) {
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(100);
    }
    expect(worst.score).toBeLessThan(best.score);
  });

  it("penalises late-night travel", () => {
    expect(computeSafetyScore({ ...base, hour: 23 }).score).toBeLessThan(computeSafetyScore(base).score);
  });

  it("penalises a large route deviation and explains why", () => {
    const r = computeSafetyScore({ ...base, routeDeviationMeters: 600 });
    expect(r.score).toBeLessThan(computeSafetyScore(base).score);
    expect(r.reasons.some((x) => /deviation/i.test(x.label) && !x.positive)).toBe(true);
  });

  it("maps scores to bands", () => {
    expect(scoreBand(90).tone).toBe("safe");
    expect(scoreBand(60).tone).toBe("moderate");
    expect(scoreBand(20).tone).toBe("risky");
  });
});
