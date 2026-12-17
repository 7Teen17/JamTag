import { getVisibleTagCount } from "@/src/utils/getVisibleTagCount";
import { PixelRatio } from "react-native";

// At font scale 1, a tag is 6.5px per character plus 14px, and "+N" is 7px per
// character plus 4px. A 4-letter tag is 40px wide; "+1" is 18px.
const tags = (...names: string[]) => names.map((name, id) => ({ id, name, color: "#000000" }));

let fontScale: jest.SpyInstance;

beforeEach(() => {
  fontScale = jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(1);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("getVisibleTagCount", () => {
  it("shows nothing before the row has been measured or when there are no tags", () => {
    expect(getVisibleTagCount(tags("aaaa"), 0, 5)).toBe(0);
    expect(getVisibleTagCount([], 100, 5)).toBe(0);
  });

  it("shows every tag when they all fit", () => {
    // 40 + 5 + 40 = 85
    expect(getVisibleTagCount(tags("aaaa", "bbbb"), 85, 5)).toBe(2);
  });

  it("drops tags until the +N counter fits too", () => {
    // Two tags fit (85px), but 85 + 5 + "+1" (18) = 108 > 100, so only one shows.
    expect(getVisibleTagCount(tags("aaaa", "bbbb", "cccc"), 100, 5)).toBe(1);
    // With room for the counter, two show.
    expect(getVisibleTagCount(tags("aaaa", "bbbb", "cccc"), 108, 5)).toBe(2);
  });

  it("always shows at least one tag, so a long first tag can be truncated", () => {
    expect(getVisibleTagCount(tags("a very long tag name", "b"), 50, 5)).toBe(1);
  });

  it("accounts for the user's font size", () => {
    expect(getVisibleTagCount(tags("aaaa", "bbbb"), 110, 5)).toBe(2);

    // At 2x, each tag is 66px, so only one fits alongside the counter.
    fontScale.mockReturnValue(2);
    expect(getVisibleTagCount(tags("aaaa", "bbbb"), 110, 5)).toBe(1);
  });
});
