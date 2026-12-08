import { describe, expect, it } from "vitest";
import type { Message, ToolStatus } from "../types";
import {
  addRange,
  displayTarget,
  READING_HEADING,
  READING_TARGETS_MAX,
  READING_TERMS_MAX,
  READING_URL_MAX_CHARS,
  READING_WINDOW_MS,
  readingMeasureOf,
  readingRecordText,
  WRITTEN_FILES_LEAD,
  WRITTEN_FILES_MAX,
  writtenFilesOf,
} from "./readingProgress";
import { SCHEDULED_RUN_CONTINUES, SCHEDULED_RUN_FRESH } from "./systemEvents";

const PAGE = "https://example.test/long-page";
const FILE = "C:/Notes/report.txt";

interface ReadOptions {
  args?: Record<string, unknown>;
  content?: string;
  truncated?: boolean;
  status?: ToolStatus;
  name?: string;
  at?: number;
}

/** A tool row for one call, as the runner stores it. The arguments default to the target. */
function read(target: string, options: ReadOptions = {}): Message {
  const name = options.name ?? "web_fetch";
  const key = name === "read_text_file" ? "path" : "url";
  const args = options.args ?? { [key]: target };
  const content = options.content ?? "Some text.";
  return {
    id: `t-${Math.random()}`,
    role: "tool",
    kind: "tool",
    content,
    timestamp: options.at ?? 1,
    toolRecord: {
      callId: "c",
      name,
      arguments: JSON.stringify(args),
      status: options.status ?? "ok",
      approval: "auto",
      truncated: options.truncated,
    },
  };
}

/** The backend's note at the end of a cut result: the characters shown (1-based) and the text's length. */
function cutNote(from: number, end: number, total: number): string {
  return `\n[truncated: showing characters ${from}-${end} of ${total}; call again with start=${end} to read on]`;
}

/** The result of a read cut after `end` characters of `total`, from character `from` (1-based). */
function cut(end: number, total: number, from = 1): string {
  return `Page text${cutNote(from, end, total)}`;
}

/** A find result for one term, with its note when more matches are unread. */
function found(term: string, moreFrom?: number): string {
  const body = `Pricing: 5 dollars.\n\nFile links:\n- https://example.test/a`;
  if (moreFrom === undefined) return body;
  return `${body}\n\nNote: 2 more matches for "${term}". Call again with find="${term}" and start=${moreFrom} to read on.`;
}

function search(term: string, content: string, options: ReadOptions = {}): Message {
  return read(PAGE, { ...options, args: { url: PAGE, find: term, ...options.args }, content });
}

function user(content: string): Message {
  return { id: `u-${content}`, role: "user", content, timestamp: 1 };
}

function divider(systemType: string, at: number): Message {
  return {
    id: `divider-${at}`,
    role: "system",
    kind: "system",
    systemType,
    content: "Scheduled run",
    timestamp: at,
  };
}

/** The record's lines, without the heading. */
function linesOf(messages: Message[], answerNow = false): string[] {
  const text = readingRecordText(messages, answerNow) ?? "";
  return text.split("\n").slice(1);
}

describe("readingRecordText", () => {
  it("is null when no page or file was read or searched", () => {
    expect(readingRecordText([user("Hello.")], false)).toBeNull();
    expect(readingRecordText([], false)).toBeNull();
  });

  it("starts with the heading that says the app wrote it", () => {
    const text = readingRecordText(
      [read(PAGE, { content: cut(1000, 5000), truncated: true })],
      false,
    );
    expect(text?.split("\n")[0]).toBe(READING_HEADING);
    expect(READING_HEADING).toBe(
      "Reading record (written by the app from your tool results, not by the user):",
    );
  });

  it("says where a cut read stops, and the start the next unread character is at", () => {
    expect(linesOf([read(PAGE, { content: cut(1000, 5000), truncated: true })])).toEqual([
      `- ${PAGE}: read 1-1000 of 5000; unread from start=1000.`,
    ]);
  });

  it("keeps the gaps: each run read, then the next unread start from the start", () => {
    const span = [
      read(PAGE, { content: cut(3951, 76051), truncated: true }),
      read(PAGE, {
        args: { url: PAGE, start: 12553 },
        content: cut(21155, 76051, 12554),
        truncated: true,
      }),
    ];
    expect(linesOf(span)).toEqual([
      `- ${PAGE}: read 1-3951, 12554-21155 of 76051; unread from start=3951.`,
    ]);
  });

  it("merges reads that touch, so a read on from the end of the last one is one run", () => {
    const span = [
      read(PAGE, { content: cut(1000, 5000), truncated: true }),
      read(PAGE, {
        args: { url: PAGE, start: 1000 },
        content: cut(2000, 5000, 1001),
        truncated: true,
      }),
    ];
    expect(linesOf(span)).toEqual([`- ${PAGE}: read 1-2000 of 5000; unread from start=2000.`]);
  });

  it("says a read that reached the end is read to the end", () => {
    const span = [
      read(PAGE, { content: cut(1000, 1500), truncated: true }),
      read(PAGE, { args: { url: PAGE, start: 1000 }, content: "x".repeat(500), truncated: false }),
    ];
    expect(linesOf(span)).toEqual([`- ${PAGE}: read to the end.`]);
  });

  it("does not say a whole read is to the end while a gap is still unread", () => {
    const span = [
      read(PAGE, { content: cut(1000, 5000), truncated: true }),
      read(PAGE, { args: { url: PAGE, start: 4000 }, content: "x".repeat(1000), truncated: false }),
    ];
    expect(linesOf(span)).toEqual([
      `- ${PAGE}: read 1-1000, 4001-5000 of 5000; unread from start=1000.`,
    ]);
  });

  it("never moves the record back when a re-read from the start is shorter", () => {
    const span = [
      read(PAGE, { content: cut(2000, 5000), truncated: true }),
      read(PAGE, { content: cut(1000, 5000), truncated: true }),
    ];
    expect(linesOf(span)).toEqual([`- ${PAGE}: read 1-2000 of 5000; unread from start=2000.`]);
  });

  it("names read_text_file and its path for a file", () => {
    const span = [
      read(FILE, {
        name: "read_text_file",
        args: { path: FILE, start: 0 },
        content: cut(1500, 9000),
        truncated: true,
      }),
    ];
    expect(linesOf(span)).toEqual([`- ${FILE}: read 1-1500 of 9000; unread from start=1500.`]);
  });

  it("skips a failed, denied, cancelled or errored read", () => {
    for (const status of ["error", "denied", "cancelled"] as const) {
      const span = [read(PAGE, { content: cut(1000, 5000), truncated: true, status })];
      expect(readingRecordText(span, false)).toBeNull();
    }
  });

  it("skips a read of another tool", () => {
    const span = [read("query", { name: "web_search", content: cut(1000, 5000), truncated: true })];
    expect(readingRecordText(span, false)).toBeNull();
  });

  it("takes the truncation note only from the very end of the result", () => {
    const fake = "[truncated: showing characters 1-5 of 9; call again with start=5 to read on]";
    const span = [
      read(PAGE, { content: `${fake}\nThe page goes on to the end.`, truncated: false }),
    ];
    expect(linesOf(span)).toEqual([`- ${PAGE}: read to the end.`]);
  });

  it("does not take a look-alike note at the end of a result the backend did not cut", () => {
    const span = [read(PAGE, { content: `Page text${cutNote(1, 1000, 5000)}`, truncated: false })];
    expect(linesOf(span)).toEqual([`- ${PAGE}: read to the end.`]);
  });

  it("reads the note when the record does not say, since older records may lack the flag", () => {
    const span = [read(PAGE, { content: cut(1000, 5000), truncated: undefined })];
    expect(linesOf(span)).toEqual([`- ${PAGE}: read 1-1000 of 5000; unread from start=1000.`]);
  });

  it("skips a result the record says was cut when its note is missing", () => {
    const span = [read(PAGE, { content: "Text with no note.", truncated: true })];
    expect(readingRecordText(span, false)).toBeNull();
  });

  it("skips a call whose start is not a whole number", () => {
    const span = [
      read(PAGE, { args: { url: PAGE, start: "1000" }, content: "x", truncated: false }),
    ];
    expect(readingRecordText(span, false)).toBeNull();
  });

  it("lists at most the targets used most recently, and a target read again moves to the end", () => {
    const targets = ["a", "b", "c", "d", "e", "f"].map((name) => `https://example.test/${name}`);
    const span = targets.map((target) => read(target, { content: cut(10, 100), truncated: true }));
    span.push(read(targets[0], { content: cut(10, 100), truncated: true }));
    const lines = linesOf(span);
    expect(lines).toHaveLength(READING_TARGETS_MAX);
    expect(lines[lines.length - 1]).toContain("https://example.test/a:");
    expect(lines.join("\n")).not.toContain("https://example.test/b:");
    expect(lines[0]).toContain("https://example.test/c:");
  });

  it("keeps the same page and the same file apart when they share a name", () => {
    const span = [
      read("notes", { content: cut(10, 100), truncated: true }),
      read("notes", { name: "read_text_file", content: "Done.", args: { path: "notes" } }),
    ];
    const lines = linesOf(span);
    expect(lines).toContain("- notes: read 1-10 of 100; unread from start=10.");
    expect(lines).toContain("- notes: read to the end.");
  });

  it("omits the start hints in the answer-now form, and says what was only partly read", () => {
    const span = [read(PAGE, { content: cut(1000, 5000), truncated: true })];
    expect(linesOf(span, true)).toEqual([`- ${PAGE}: read 1-1000 of 5000; the rest not read.`]);
    expect(readingRecordText(span, true)).not.toContain("start=");
  });

  describe("a find term", () => {
    it("is listed under its target with no read part when the target was only searched", () => {
      const span = [search("pricing", found("pricing"))];
      expect(linesOf(span)).toEqual([`- ${PAGE}: nothing read.`, `  find: "pricing": matched.`]);
    });

    it("says a term with no match, from the text of the result", () => {
      const span = [search("refund", 'No text matches "refund".')];
      expect(linesOf(span)).toEqual([`- ${PAGE}: nothing read.`, `  find: "refund": no match.`]);
    });

    it("says more matches are unread, with the start to read on from", () => {
      const span = [search("pricing", found("pricing", 4200))];
      expect(linesOf(span)).toEqual([
        `- ${PAGE}: nothing read.`,
        `  find: "pricing": matched, more matches unread from start=4200.`,
      ]);
    });

    it("does not change the ranges of the target, which only a sequential read moves", () => {
      const span = [
        read(PAGE, { content: cut(1000, 5000), truncated: true }),
        search("pricing", found("pricing", 4200)),
      ];
      expect(linesOf(span)).toEqual([
        `- ${PAGE}: read 1-1000 of 5000; unread from start=1000.`,
        `  find: "pricing": matched, more matches unread from start=4200.`,
      ]);
    });

    it("keeps the newest search of each term, and at most the newest four terms", () => {
      const terms = ["a", "b", "c", "d", "e"];
      const span = terms.map((term) => search(term, `No text matches "${term}".`));
      span.push(search("b", found("b", 9)));
      const line = linesOf(span)[1] ?? "";
      expect(line.split(";")).toHaveLength(READING_TERMS_MAX);
      expect(line).not.toContain('"a"');
      expect(line).toContain('"b": matched, more matches unread from start=9.');
    });

    it("counts a blank find as no find", () => {
      const span = [
        read(PAGE, { args: { url: PAGE, find: "   " }, content: "Text.", truncated: false }),
      ];
      expect(linesOf(span)).toEqual([`- ${PAGE}: read to the end.`]);
    });
  });

  it("drops the #fragment of a long URL in the record, as displayTarget does", () => {
    const base = `https://example.test/${"x".repeat(150)}`;
    const span = [read(`${base}#${"y".repeat(100)}`, { content: cut(10, 100), truncated: true })];
    expect(linesOf(span)[0]).toBe(`- ${base}: read 1-10 of 100; unread from start=10.`);
  });

  describe("the window and the run", () => {
    it("leaves out a read more than an hour before the newest message of the run", () => {
      const now = 10 * READING_WINDOW_MS;
      const span = [
        read(PAGE, { content: cut(1000, 5000), truncated: true, at: now - READING_WINDOW_MS - 1 }),
        read("https://example.test/recent", { content: cut(10, 100), truncated: true, at: now }),
      ];
      expect(linesOf(span)).toEqual([
        "- https://example.test/recent: read 1-10 of 100; unread from start=10.",
      ]);
    });

    it("keeps a read exactly an hour before the newest message", () => {
      const now = 10 * READING_WINDOW_MS;
      const span = [
        read(PAGE, { content: cut(1000, 5000), truncated: true, at: now - READING_WINDOW_MS }),
        read("https://example.test/now", { at: now }),
      ];
      const lines = linesOf(span);
      expect(lines).toHaveLength(2);
      expect(lines[0]).toContain(`${PAGE}: read 1-1000 of 5000`);
    });

    it("counts only the reads after the newest scheduled-run divider", () => {
      const span = [
        read(PAGE, { content: cut(1000, 5000), truncated: true }),
        divider(SCHEDULED_RUN_FRESH, 2),
        user("A new run."),
      ];
      expect(readingRecordText(span, false)).toBeNull();
    });

    it("counts the reads of a run that continues earlier runs from the divider on", () => {
      const span = [
        read(PAGE, { content: cut(1000, 5000), truncated: true }),
        divider(SCHEDULED_RUN_CONTINUES, 2),
        read(PAGE, {
          args: { url: PAGE, start: 1000 },
          content: cut(2000, 5000, 1001),
          truncated: true,
        }),
      ];
      expect(linesOf(span)).toEqual([`- ${PAGE}: read 1001-2000 of 5000; unread from start=0.`]);
    });

    it("counts reads made before a follow-up message, so a 'try again' does not restart the reading", () => {
      const span = [
        read(PAGE, { content: cut(1000, 5000), truncated: true }),
        user("try again"),
        read(PAGE, {
          args: { url: PAGE, start: 1000 },
          content: cut(2000, 5000, 1001),
          truncated: true,
        }),
      ];
      expect(linesOf(span)).toEqual([`- ${PAGE}: read 1-2000 of 5000; unread from start=2000.`]);
    });
  });
});

describe("readingMeasureOf", () => {
  it("is zero for a run with no reads or searches", () => {
    expect(readingMeasureOf([user("Hello.")])).toEqual({ chars: 0, searches: 0 });
  });

  it("counts the distinct characters read over every target, once each", () => {
    const span = [
      read(PAGE, { content: cut(1000, 5000), truncated: true }),
      read(PAGE, {
        args: { url: PAGE, start: 500 },
        content: cut(1200, 5000, 501),
        truncated: true,
      }),
      read(FILE, {
        name: "read_text_file",
        args: { path: FILE },
        content: cut(300, 900),
        truncated: true,
      }),
    ];
    expect(readingMeasureOf(span)).toEqual({ chars: 1200 + 300, searches: 0 });
  });

  it("counts each (target, find term) pair once, however often it is searched", () => {
    const span = [
      search("pricing", found("pricing", 4200)),
      search("pricing", found("pricing")),
      search("refund", 'No text matches "refund".'),
    ];
    expect(readingMeasureOf(span)).toEqual({ chars: 0, searches: 2 });
  });

  it("keeps the reads outside the record's window, so the measure does not drop", () => {
    const now = 10 * READING_WINDOW_MS;
    const span = [
      read(PAGE, { content: cut(1000, 5000), truncated: true, at: 1 }),
      read("x", { at: now }),
    ];
    expect(readingMeasureOf(span).chars).toBe(1000 + "Some text.".length);
  });

  it("does not count reads before the newest scheduled-run divider", () => {
    const span = [
      read(PAGE, { content: cut(1000, 5000), truncated: true }),
      divider(SCHEDULED_RUN_FRESH, 2),
    ];
    expect(readingMeasureOf(span)).toEqual({ chars: 0, searches: 0 });
  });
});

describe("addRange", () => {
  it("keeps separate runs apart and merges the ones that touch or overlap", () => {
    let ranges = addRange([], { from: 1, to: 10 });
    ranges = addRange(ranges, { from: 20, to: 30 });
    expect(ranges).toEqual([
      { from: 1, to: 10 },
      { from: 20, to: 30 },
    ]);
    ranges = addRange(ranges, { from: 11, to: 19 });
    expect(ranges).toEqual([{ from: 1, to: 30 }]);
  });
});

describe("displayTarget", () => {
  it("keeps a URL whole when it is within the limit", () => {
    expect(displayTarget("web_fetch", PAGE)).toBe(PAGE);
  });

  it("drops the #fragment of a long URL when that brings it under the limit", () => {
    const base = `https://example.test/${"x".repeat(150)}`;
    const url = `${base}#${"y".repeat(100)}`;
    expect(url.length).toBeGreaterThan(READING_URL_MAX_CHARS);
    expect(displayTarget("web_fetch", url)).toBe(base);
  });

  it("keeps a long URL whole when dropping the fragment is not enough", () => {
    const url = `https://example.test/${"x".repeat(250)}#frag`;
    expect(displayTarget("web_fetch", url)).toBe(url);
  });

  it("never shortens a file path", () => {
    const path = `C:/${"d".repeat(250)}#name`;
    expect(displayTarget("read_text_file", path)).toBe(path);
  });
});

describe("files the run wrote", () => {
  /** A successful write_text_file row, as the runner stores it. */
  function write(path: string, options: { at?: number; status?: ToolStatus } = {}): Message {
    return {
      id: `w-${path}-${options.at ?? 1}`,
      role: "tool",
      kind: "tool",
      content: `Created ${path}`,
      timestamp: options.at ?? 1,
      toolRecord: {
        callId: "c",
        name: "write_text_file",
        arguments: JSON.stringify({ path, content: "x" }),
        status: options.status ?? "ok",
        approval: "auto",
      },
    };
  }

  it("gives a record with only the files line when nothing was read", () => {
    expect(readingRecordText([write(FILE)], false)).toBe(
      `${READING_HEADING}\n${WRITTEN_FILES_LEAD} ${FILE}`,
    );
  });

  it("lists the distinct files, newest last, and a file written again moves to the end", () => {
    const span = [write("C:/a.txt"), write("C:/b.txt"), write("C:/a.txt")];
    expect(writtenFilesOf(span)).toEqual(["C:/b.txt", "C:/a.txt"]);
  });

  it("lists at most the newest five files", () => {
    const span = Array.from({ length: 7 }, (_, i) => write(`C:/f${i}.txt`));
    const files = writtenFilesOf(span);
    expect(files).toHaveLength(WRITTEN_FILES_MAX);
    expect(files[files.length - 1]).toBe("C:/f6.txt");
    expect(files[0]).toBe("C:/f2.txt");
  });

  it("keeps a file written more than an hour before the newest message", () => {
    const now = 10 * READING_WINDOW_MS;
    expect(writtenFilesOf([write(FILE, { at: 1 }), read(PAGE, { at: now })])).toEqual([FILE]);
  });

  it("counts only the writes after the newest scheduled-run divider", () => {
    const span = [
      write("C:/old.txt"),
      divider(SCHEDULED_RUN_FRESH, 2),
      write("C:/new.txt", { at: 3 }),
    ];
    expect(writtenFilesOf(span)).toEqual(["C:/new.txt"]);
  });

  it("skips a write that failed", () => {
    expect(writtenFilesOf([write(FILE, { status: "error" })])).toEqual([]);
  });

  it("is not reading progress: the measure stays at zero", () => {
    expect(readingMeasureOf([write(FILE)])).toEqual({ chars: 0, searches: 0 });
  });

  it("puts the files line after the read lines, with no call hints in the answer-now form", () => {
    const span = [read(PAGE, { content: cut(1000, 5000), truncated: true }), write(FILE)];
    expect(linesOf(span, true)).toEqual([
      `- ${PAGE}: read 1-1000 of 5000; the rest not read.`,
      `${WRITTEN_FILES_LEAD} ${FILE}`,
    ]);
    expect(readingRecordText(span, true)).not.toContain("start=");
  });
});
