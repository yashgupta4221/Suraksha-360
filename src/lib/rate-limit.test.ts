import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rate-limit";

describe("createRateLimiter", () => {
  it("allows up to the limit and then blocks", () => {
    const rl = createRateLimiter(3, 60_000);
    expect([1, 2, 3].map(() => rl.check("u1", 0).allowed)).toEqual([true, true, true]);
    expect(rl.check("u1", 0).allowed).toBe(false);
  });

  it("tracks keys independently", () => {
    const rl = createRateLimiter(1, 60_000);
    expect(rl.check("a", 0).allowed).toBe(true);
    expect(rl.check("b", 0).allowed).toBe(true);
    expect(rl.check("a", 0).allowed).toBe(false);
  });

  it("resets after the window", () => {
    const rl = createRateLimiter(1, 1000);
    rl.check("u", 0);
    expect(rl.check("u", 500).allowed).toBe(false);
    expect(rl.check("u", 1000).allowed).toBe(true);
  });
});
