import { describe, expect, it } from "vitest";
import { distanceToPathMeters, haversineMeters } from "./geo";

describe("geo", () => {
  it("haversine: 1 degree of latitude is ~111 km", () => {
    expect(haversineMeters({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111_195, -2);
  });

  it("distance to a path is ~0 on the path and grows off it", () => {
    const path = [{ lat: 26.84, lng: 75.55 }, { lat: 26.84, lng: 75.57 }];
    expect(distanceToPathMeters({ lat: 26.84, lng: 75.56 }, path)).toBeLessThan(5);
    const off = distanceToPathMeters({ lat: 26.845, lng: 75.56 }, path);
    expect(off).toBeGreaterThan(500);
    expect(off).toBeLessThan(600);
  });
});
