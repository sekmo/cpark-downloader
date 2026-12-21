import { describe, expect, it } from "vitest";
import { AUTH_TTL_SECONDS, checkPassword, createToken, verifyToken } from "./auth";

describe("auth", () => {
  const secret = "CiaoCacone1!";

  it("accepts a freshly created token", () => {
    const token = createToken(secret);
    expect(verifyToken(token, secret)).toBe(true);
  });

  it("rejects a token signed with another secret", () => {
    const token = createToken(secret);
    expect(verifyToken(token, "other")).toBe(false);
  });

  it("rejects a tampered expiry", () => {
    const token = createToken(secret);
    const [, signature] = token.split(".");
    const forgedExpiry = Math.floor(Date.now() / 1000) + AUTH_TTL_SECONDS * 2;
    expect(verifyToken(`${forgedExpiry}.${signature}`, secret)).toBe(false);
  });

  it("rejects an expired token", () => {
    const now = Date.UTC(2026, 0, 1);
    const token = createToken(secret, now);
    expect(verifyToken(token, secret, now + AUTH_TTL_SECONDS * 1000 - 1000)).toBe(true);
    expect(verifyToken(token, secret, now + AUTH_TTL_SECONDS * 1000)).toBe(false);
  });

  it("rejects missing or malformed tokens", () => {
    expect(verifyToken(undefined, secret)).toBe(false);
    expect(verifyToken("", secret)).toBe(false);
    expect(verifyToken("not-a-token", secret)).toBe(false);
    expect(verifyToken("abc.def", secret)).toBe(false);
  });

  it("checks the password", () => {
    expect(checkPassword("CiaoCacone1!", secret)).toBe(true);
    expect(checkPassword("ciaocacone1!", secret)).toBe(false);
    expect(checkPassword("short", secret)).toBe(false);
    expect(checkPassword("", secret)).toBe(false);
  });
});
