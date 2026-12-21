import { describe, expect, it } from "vitest";
import type { ToolGrant } from "../types";
import {
  addGrantTo,
  grantButtonLabel,
  grantCovers,
  grantLabel,
  grantTargetOf,
  removeGrantFrom,
  sameGrant,
  withLoadedGrants,
} from "./toolGrants";

/** The arguments a tool call carries, as the model sends them. */
function args(value: Record<string, unknown>): string {
  return JSON.stringify(value);
}

function grant(toolName: string, target: string, sessionId = "chat-1"): ToolGrant {
  return { sessionId, toolName, target, createdAt: 1 };
}

describe("grantTargetOf: web_fetch", () => {
  it("is the lowercase host of the URL", () => {
    expect(grantTargetOf("web_fetch", args({ url: "https://Example.COM/a?b=1" }))).toBe(
      "example.com",
    );
  });

  it("keeps the port out of the host", () => {
    expect(grantTargetOf("web_fetch", args({ url: "http://docs.example.com:8080/x" }))).toBe(
      "docs.example.com",
    );
  });

  it("keeps a subdomain as its own host", () => {
    expect(grantTargetOf("web_fetch", args({ url: "https://a.example.com/" }))).toBe(
      "a.example.com",
    );
  });

  it("is null when the URL cannot be parsed", () => {
    expect(grantTargetOf("web_fetch", args({ url: "not a url" }))).toBeNull();
  });

  it("is null for a scheme other than http or https", () => {
    expect(grantTargetOf("web_fetch", args({ url: "ftp://example.com/file" }))).toBeNull();
    expect(grantTargetOf("web_fetch", args({ url: "file:///C:/notes/a.txt" }))).toBeNull();
  });

  it("is null when there is no URL string or the arguments are not JSON", () => {
    expect(grantTargetOf("web_fetch", args({}))).toBeNull();
    expect(grantTargetOf("web_fetch", args({ url: 42 }))).toBeNull();
    expect(grantTargetOf("web_fetch", "{not json")).toBeNull();
  });
});

describe("grantTargetOf: file tools", () => {
  it("is the folder that holds the file, with back slashes", () => {
    expect(grantTargetOf("read_text_file", args({ path: "C:\\Work\\docs\\a.txt" }))).toBe(
      "C:\\Work\\docs",
    );
  });

  it("reads forward slashes as the same folder", () => {
    expect(grantTargetOf("write_text_file", args({ path: "C:/Work/docs/a.txt" }))).toBe(
      "C:\\Work\\docs",
    );
  });

  it("keeps the case of the path for the label, and drops repeated and dot separators", () => {
    expect(grantTargetOf("read_image", args({ path: "c:\\\\WORK\\.\\Docs\\a.png" }))).toBe(
      "c:\\WORK\\Docs",
    );
  });

  it("gives the drive root for a file in the root of a drive", () => {
    expect(grantTargetOf("read_text_file", args({ path: "C:\\a.txt" }))).toBe("C:\\");
  });

  it("gives a share folder for a file under a network share", () => {
    expect(grantTargetOf("read_text_file", args({ path: "\\\\server\\share\\dir\\a.txt" }))).toBe(
      "\\\\server\\share\\dir",
    );
    expect(grantTargetOf("read_text_file", args({ path: "\\\\server\\share\\a.txt" }))).toBe(
      "\\\\server\\share",
    );
  });

  it("gives a POSIX folder for a POSIX path", () => {
    expect(grantTargetOf("read_text_file", args({ path: "/home/me/a.txt" }))).toBe("/home/me");
    expect(grantTargetOf("read_text_file", args({ path: "/a.txt" }))).toBe("/");
  });

  it("is null for a path with a .. segment, which could leave the folder it names", () => {
    expect(grantTargetOf("read_text_file", args({ path: "C:\\Work\\..\\etc\\a.txt" }))).toBeNull();
    expect(grantTargetOf("read_text_file", args({ path: "C:/Work/../etc/a.txt" }))).toBeNull();
    expect(grantTargetOf("read_text_file", args({ path: "/home/../etc/a.txt" }))).toBeNull();
  });

  it("is null for a relative path", () => {
    expect(grantTargetOf("read_text_file", args({ path: "docs\\a.txt" }))).toBeNull();
    expect(grantTargetOf("read_text_file", args({ path: "a.txt" }))).toBeNull();
    expect(grantTargetOf("read_text_file", args({ path: "\\docs\\a.txt" }))).toBeNull();
  });

  it("is null for a path that names a folder, or a drive root, not a file", () => {
    expect(grantTargetOf("read_text_file", args({ path: "C:\\Work\\docs\\" }))).toBeNull();
    expect(grantTargetOf("read_text_file", args({ path: "C:\\" }))).toBeNull();
    expect(grantTargetOf("read_text_file", args({ path: "/" }))).toBeNull();
  });

  it("is null when the path is missing or blank", () => {
    expect(grantTargetOf("read_text_file", args({}))).toBeNull();
    expect(grantTargetOf("read_text_file", args({ path: "   " }))).toBeNull();
  });
});

describe("grantTargetOf: list_directory", () => {
  it("is the folder itself, normalised", () => {
    expect(grantTargetOf("list_directory", args({ path: "C:\\Work\\docs\\" }))).toBe(
      "C:\\Work\\docs",
    );
    expect(grantTargetOf("list_directory", args({ path: "C:/Work/docs" }))).toBe("C:\\Work\\docs");
  });

  it("keeps a drive root as the folder", () => {
    expect(grantTargetOf("list_directory", args({ path: "C:\\" }))).toBe("C:\\");
  });

  it("is null for a relative path or a .. segment", () => {
    expect(grantTargetOf("list_directory", args({ path: "docs" }))).toBeNull();
    expect(grantTargetOf("list_directory", args({ path: "C:\\Work\\.." }))).toBeNull();
  });
});

describe("grantTargetOf: other tools", () => {
  it("is the whole tool (empty) for web_search, an MCP tool and any other tool", () => {
    expect(grantTargetOf("web_search", args({ query: "rust" }))).toBe("");
    expect(grantTargetOf("mcp__files__read", args({ path: "C:\\x" }))).toBe("");
    expect(grantTargetOf("system_info", "not even json")).toBe("");
  });
});

describe("grantCovers", () => {
  it("needs the same tool name", () => {
    expect(grantCovers(grant("web_fetch", "example.com"), "web_search", "example.com")).toBe(false);
  });

  it("a whole-tool grant covers every call of the tool, scoped or not", () => {
    const whole = grant("web_search", "");
    expect(grantCovers(whole, "web_search", "")).toBe(true);
    expect(grantCovers(grant("web_fetch", ""), "web_fetch", null)).toBe(true);
    expect(grantCovers(grant("web_fetch", ""), "web_fetch", "example.com")).toBe(true);
  });

  it("a scoped grant does not cover a call that cannot be scoped", () => {
    expect(grantCovers(grant("web_fetch", "example.com"), "web_fetch", null)).toBe(false);
    expect(grantCovers(grant("read_text_file", "C:\\Work"), "read_text_file", null)).toBe(false);
  });

  describe("hosts", () => {
    it("covers the same host, whatever the case", () => {
      expect(grantCovers(grant("web_fetch", "example.com"), "web_fetch", "example.com")).toBe(true);
      expect(grantCovers(grant("web_fetch", "Example.com"), "web_fetch", "example.COM")).toBe(true);
    });

    it("does not cover a subdomain, nor the parent domain of the granted host", () => {
      expect(grantCovers(grant("web_fetch", "example.com"), "web_fetch", "a.example.com")).toBe(
        false,
      );
      expect(grantCovers(grant("web_fetch", "a.example.com"), "web_fetch", "example.com")).toBe(
        false,
      );
    });

    it("does not cover a host that only ends with the granted name", () => {
      expect(grantCovers(grant("web_fetch", "example.com"), "web_fetch", "myexample.com")).toBe(
        false,
      );
    });
  });

  describe("folders", () => {
    const docs = grant("read_text_file", "C:\\Work\\docs");

    it("covers the folder itself and the files and folders inside it", () => {
      expect(grantCovers(docs, "read_text_file", "C:\\Work\\docs")).toBe(true);
      expect(grantCovers(docs, "read_text_file", "C:\\Work\\docs\\sub")).toBe(true);
      expect(grantCovers(docs, "read_text_file", "C:\\Work\\docs\\sub\\deeper")).toBe(true);
    });

    it("never covers C:\\docs-private for C:\\docs: a prefix is not a folder", () => {
      expect(grantCovers(docs, "read_text_file", "C:\\Work\\docs-private")).toBe(false);
      expect(grantCovers(docs, "read_text_file", "C:\\Work\\docs-private\\a")).toBe(false);
    });

    it("does not cover the folder above the grant", () => {
      expect(grantCovers(docs, "read_text_file", "C:\\Work")).toBe(false);
      expect(
        grantCovers(
          grant("read_text_file", "C:\\Work\\docs\\sub"),
          "read_text_file",
          "C:\\Work\\docs",
        ),
      ).toBe(false);
    });

    it("compares Windows folders without case and with either separator", () => {
      expect(grantCovers(docs, "read_text_file", "c:\\work\\DOCS\\a")).toBe(true);
      expect(grantTargetOf("read_text_file", args({ path: "c:/work/DOCS/a.txt" }))).toBe(
        "c:\\work\\DOCS",
      );
      expect(
        grantCovers(
          docs,
          "read_text_file",
          grantTargetOf("read_text_file", args({ path: "c:/work/DOCS/a.txt" })),
        ),
      ).toBe(true);
    });

    it("does not cover another drive", () => {
      expect(grantCovers(docs, "read_text_file", "D:\\Work\\docs")).toBe(false);
    });

    it("a drive-root grant covers the whole drive", () => {
      expect(grantCovers(grant("read_text_file", "C:\\"), "read_text_file", "C:\\Work\\docs")).toBe(
        true,
      );
    });

    it("a POSIX folder covers its contents, and is case-sensitive", () => {
      const home = grant("read_text_file", "/home/me");
      expect(grantCovers(home, "read_text_file", "/home/me/notes")).toBe(true);
      expect(grantCovers(home, "read_text_file", "/home/me2")).toBe(false);
      expect(grantCovers(home, "read_text_file", "/Home/me")).toBe(false);
    });

    it("the list tool's grant covers the file tools' calls on the same folder", () => {
      const listed = grant("list_directory", "C:\\Work\\docs");
      expect(grantCovers(listed, "list_directory", "C:\\Work\\docs\\sub")).toBe(true);
      expect(grantCovers(listed, "read_text_file", "C:\\Work\\docs")).toBe(false);
    });
  });
});

describe("grantButtonLabel", () => {
  it("is short for a chat and for a Dispatch conversation", () => {
    expect(grantButtonLabel(false)).toBe("Allow for this chat");
    expect(grantButtonLabel(true)).toBe("Allow for this conversation");
  });
});

describe("grantLabel", () => {
  it("names the host of a web_fetch grant, for the chat", () => {
    expect(grantLabel("web_fetch", "example.com", "Fetch web page", false)).toBe(
      "Allow example.com for this chat",
    );
  });

  it("names the host for a conversation in Dispatch", () => {
    expect(grantLabel("web_fetch", "example.com", "Fetch web page", true)).toBe(
      "Allow example.com for this conversation",
    );
  });

  it("names the folder of a file tool", () => {
    expect(grantLabel("read_text_file", "C:\\Users\\me\\docs", "Read text file", false)).toBe(
      "Allow the folder C:\\Users\\me\\docs for this chat",
    );
  });

  it("names the tool when the grant is for the whole tool", () => {
    expect(grantLabel("web_search", "", "Web search", false)).toBe(
      "Allow Web search for this chat",
    );
    expect(grantLabel("web_search", "", "Web search", true)).toBe(
      "Allow Web search for this conversation",
    );
  });
});

describe("grant bookkeeping", () => {
  it("sameGrant compares the conversation, tool and target", () => {
    expect(sameGrant(grant("web_fetch", "a.com"), grant("web_fetch", "a.com"))).toBe(true);
    expect(sameGrant(grant("web_fetch", "a.com"), grant("web_fetch", "b.com"))).toBe(false);
    expect(sameGrant(grant("web_fetch", "a.com"), grant("web_fetch", "a.com", "chat-2"))).toBe(
      false,
    );
  });

  it("addGrantTo groups by conversation and keeps one copy of a grant", () => {
    const once = addGrantTo({}, grant("web_fetch", "a.com"));
    expect(addGrantTo(once, grant("web_fetch", "a.com"))).toBe(once);
    expect(addGrantTo(once, grant("web_fetch", "b.com", "chat-2"))).toEqual({
      "chat-1": [grant("web_fetch", "a.com")],
      "chat-2": [grant("web_fetch", "b.com", "chat-2")],
    });
  });

  it("removeGrantFrom drops the grant, and the conversation when it has none left", () => {
    const both = addGrantTo(
      addGrantTo({}, grant("web_fetch", "a.com")),
      grant("web_fetch", "b.com"),
    );
    const oneLeft = removeGrantFrom(both, grant("web_fetch", "a.com"));
    expect(oneLeft).toEqual({ "chat-1": [grant("web_fetch", "b.com")] });
    expect(removeGrantFrom(oneLeft, grant("web_fetch", "b.com"))).toEqual({});
  });

  it("removeGrantFrom returns the same map when nothing matches", () => {
    const map = addGrantTo({}, grant("web_fetch", "a.com"));
    expect(removeGrantFrom(map, grant("web_fetch", "other.com"))).toBe(map);
  });

  it("withLoadedGrants adds the saved grants and keeps one copy of each", () => {
    const current = addGrantTo({}, grant("web_fetch", "a.com"));
    const merged = withLoadedGrants(current, [
      grant("web_fetch", "a.com"),
      grant("list_directory", "C:\\Work", "chat-2"),
    ]);
    expect(merged).toEqual({
      "chat-1": [grant("web_fetch", "a.com")],
      "chat-2": [grant("list_directory", "C:\\Work", "chat-2")],
    });
  });
});
