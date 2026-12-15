import { describe, expect, it } from "vitest";
import { signVisionToken, verifyVisionToken } from "./vision-token";

const SECRET = "s".repeat(32);

describe("vision tokens", () => {
  it("round-trips", () => {
    const { token, expiresAt } = signVisionToken("user-1", SECRET, 1000, 600);
    expect(expiresAt).toBe(1600);
    expect(verifyVisionToken(token, SECRET, 1001)).toEqual({ sub: "user-1", exp: 1600 });
  });

  it("rejects expired tokens", () => {
    const { token } = signVisionToken("u", SECRET, 1000, 600);
    expect(verifyVisionToken(token, SECRET, 1600)).toBeNull();
  });

  it("rejects a different secret", () => {
    const { token } = signVisionToken("u", SECRET, 1000, 600);
    expect(verifyVisionToken(token, "t".repeat(32), 1001)).toBeNull();
  });

  it("rejects a tampered payload", () => {
    const { token } = signVisionToken("u", SECRET, 1000, 600);
    const [, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "admin", exp: 9e9 })).toString("base64url");
    expect(verifyVisionToken(`${forged}.${sig}`, SECRET, 1001)).toBeNull();
  });

  it("refuses short secrets", () => {
    expect(() => signVisionToken("u", "short")).toThrow();
  });

  it("matches the fixture the Python service is tested against", () => {
    // vision-service/tests/fixtures.py holds this exact token.
    expect(signVisionToken("u", SECRET, 2_000_000_000 - 600, 600).token).toBe(
      "eyJzdWIiOiJ1IiwiZXhwIjoyMDAwMDAwMDAwfQ.M3o-DZsJHZw4oZUyhARqAEMaav785R0BdNsUXt9EUuE"
    );
  });
});
