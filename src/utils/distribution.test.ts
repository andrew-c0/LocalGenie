import { describe, expect, it } from "vitest";
import { MICROSOFT_STORE_URL, parseDistributionChannel, updateActions } from "./distribution";

describe("parseDistributionChannel", () => {
  it("reads store as the Store channel", () => {
    expect(parseDistributionChannel("store")).toBe("store");
  });

  it("reads direct, and anything else, as the direct channel", () => {
    expect(parseDistributionChannel("direct")).toBe("direct");
    expect(parseDistributionChannel("Store")).toBe("direct");
    expect(parseDistributionChannel(undefined)).toBe("direct");
    expect(parseDistributionChannel(null)).toBe("direct");
  });
});

describe("updateActions", () => {
  it("a direct build installs in the app and never opens the Store", () => {
    expect(updateActions("direct")).toEqual({ installInApp: true, openStore: false });
  });

  it("a Store build only opens the Store and never installs in the app", () => {
    expect(updateActions("store")).toEqual({ installInApp: false, openStore: true });
  });

  it("offers nothing before the channel is known", () => {
    expect(updateActions(null)).toEqual({ installInApp: false, openStore: false });
  });
});

describe("MICROSOFT_STORE_URL", () => {
  it("is the LocalGenie listing", () => {
    expect(MICROSOFT_STORE_URL).toBe("ms-windows-store://pdp/?productid=9PC8T8VJPFR8");
  });
});
