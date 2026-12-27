import { describe, expect, it } from "vitest";
import { cookieHeader, readSetCookie } from "~/session/cookies";

const now = Date.parse("2026-12-26T12:00:00Z");
describe("session cookies", () => {
  it("separates cookies joined by commas, dates included", () => {
    const jar = readSetCookie(
      {},
      "a.session_token=abc.def%3D; Max-Age=604800; Expires=Sat, 02 Jan 2027 12:00:00 GMT; Path=/; HttpOnly, a.session_data=xyz; Max-Age=300; Path=/",
      now,
    );
    expect(jar).toEqual({
      "a.session_token": "abc.def%3D",
      "a.session_data": "xyz",
    });
    expect(cookieHeader(jar)).toBe(
      "a.session_token=abc.def%3D; a.session_data=xyz",
    );
  });
  it.each([
    "s=; Path=/",
    "s=x; Max-Age=0",
    "s=x; Expires=Thu, 01 Jan 1970 00:00:00 GMT",
  ])("forgets an expired one: %s", (header) => {
    expect(readSetCookie({ s: "old", other: "1" }, header, now)).toEqual({
      other: "1",
    });
  });
  it("keeps the same jar when nothing was sent", () => {
    const jar = { s: "1" };
    expect(readSetCookie(jar, null, now)).toBe(jar);
  });
});
