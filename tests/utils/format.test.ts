import { daysAgoLabel } from "@/src/utils/format";

describe("daysAgoLabel", () => {
  const day = 86_400_000;
  const now = 100 * day;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(now);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("counts whole days", () => {
    expect(daysAgoLabel(now - 1000)).toBe("today");
    expect(daysAgoLabel(now - day)).toBe("yesterday");
    expect(daysAgoLabel(now - 3 * day - 1000)).toBe("3 days ago");
  });

  it("treats a time in the future as today", () => {
    expect(daysAgoLabel(now + day)).toBe("today");
  });
});
