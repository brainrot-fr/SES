import { describe, expect, it } from "@jest/globals";
import { friendlyError } from "./friendlyError";

const t = (key: string) => `translated:${key}`;

describe("friendlyError", () => {
  it("uses the offline translation for network failures", () => {
    expect(friendlyError(new Error("Network request failed"), t)).toBe(
      "translated:errorOffline",
    );
  });

  it("preserves a useful server error message", () => {
    expect(friendlyError(new Error("Invalid login credentials"), t)).toBe(
      "Invalid login credentials",
    );
  });

  it("uses the requested translated fallback when there is no message", () => {
    expect(friendlyError(null, t, "authGenericError")).toBe(
      "translated:authGenericError",
    );
  });
});
