import { describe, expect, it } from "vitest";
import { plainTextOf } from "./markdownPlain";

describe("plainTextOf", () => {
  it("returns an empty string for blank input", () => {
    expect(plainTextOf("")).toBe("");
    expect(plainTextOf("   \n\t ")).toBe("");
  });

  it("drops bold, italic, strikethrough and their underscore forms", () => {
    expect(plainTextOf("**Brief introduction to Visual Studio**")).toBe(
      "Brief introduction to Visual Studio",
    );
    expect(plainTextOf("*italic* and _under_ and ~~gone~~")).toBe("italic and under and gone");
    expect(plainTextOf("__strong__ and ***both***")).toBe("strong and both");
  });

  it("drops headings, quotes and list bullets and keeps their words", () => {
    expect(plainTextOf("# Title\n\nBody text")).toBe("Title Body text");
    expect(plainTextOf("> quoted line\n> second")).toBe("quoted line second");
    expect(plainTextOf("- one\n- two\n1. three\n- [x] done")).toBe("one two three done");
  });

  it("turns tables into their cells, leaving out the separator row", () => {
    expect(plainTextOf("| a | b |\n|---|---|\n| 1 | 2 |")).toBe("a · b 1 · 2");
  });

  it("keeps code text and drops the fences and backticks", () => {
    expect(plainTextOf("```python\nprint(1)\n```")).toBe("print(1)");
    expect(plainTextOf("Use `snake_case_name` here")).toBe("Use snake_case_name here");
    expect(plainTextOf("Run ```npm test``` now")).toBe("Run npm test now");
  });

  it("keeps the text of links and images, and of autolinks", () => {
    expect(plainTextOf("[docs](https://example.com/a)")).toBe("docs");
    expect(plainTextOf("![logo](https://example.com/z.png)")).toBe("logo");
    expect(plainTextOf("<https://example.com>")).toBe("https://example.com");
  });

  it("keeps bare URLs whole, underscores and stars included", () => {
    expect(plainTextOf("see https://example.com/some_path_here")).toBe(
      "see https://example.com/some_path_here",
    );
    expect(plainTextOf("https://x.dev/*a*_b_")).toBe("https://x.dev/*a*_b_");
  });

  it("leaves snake_case and arithmetic alone", () => {
    expect(plainTextOf("snake_case_var and my_other_var")).toBe("snake_case_var and my_other_var");
    expect(plainTextOf("2*3 and 4 * 5 and 6*7*8")).toBe("2*3 and 4 * 5 and 6*7*8");
    expect(plainTextOf("2*3*4")).toBe("2*3*4");
  });

  it("drops markers cut off by a truncation", () => {
    expect(plainTextOf("**Brief introduction to Vis…")).toBe("Brief introduction to Vis…");
    expect(plainTextOf("This is *emph")).toBe("This is emph");
    expect(plainTextOf("Link [text](https://very-long")).toBe("Link text");
    expect(plainTextOf("Code `open")).toBe("Code open");
    expect(plainTextOf("say **done**, then **")).toBe("say done, then");
  });

  it("shows escaped characters as themselves", () => {
    expect(plainTextOf("a\\*b \\_c\\_")).toBe("a*b _c_");
  });

  it("flattens line breaks into single spaces", () => {
    expect(plainTextOf("first\n\n  second   line")).toBe("first second line");
  });
});
