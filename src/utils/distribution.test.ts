import { describe, expect, it } from "vitest";
import { checksUpdateFeed, MICROSOFT_STORE_URL, parseDistributionChannel } from "./distribution";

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

describe("checksUpdateFeed", () => {
  it("a direct build checks the feed and installs in the app", () => {
    expect(checksUpdateFeed("direct")).toBe(true);
  });

  it("a Store build never checks the feed", () => {
    expect(checksUpdateFeed("store")).toBe(false);
  });

  it("checks nothing before the channel is known", () => {
    expect(checksUpdateFeed(null)).toBe(false);
  });
});

describe("MICROSOFT_STORE_URL", () => {
  it("is the LocalGenie listing", () => {
    expect(MICROSOFT_STORE_URL).toBe("ms-windows-store://pdp/?productid=9PC8T8VJPFR8");
  });
});
