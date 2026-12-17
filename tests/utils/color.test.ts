import { getContrastingTextColor } from "@/src/utils/color";

describe("getContrastingTextColor", () => {
  it("uses white text on dark colors and black text on light ones", () => {
    expect(getContrastingTextColor("#000000")).toBe("#FFFFFF");
    expect(getContrastingTextColor("#2563EB")).toBe("#FFFFFF");
    expect(getContrastingTextColor("#FFFFFF")).toBe("#000000");
    expect(getContrastingTextColor("#FDE047")).toBe("#000000");
  });

  it("blends a see-through color with the surface behind it", () => {
    // Half-transparent white over the bottom sheet's #202020 reads as mid grey.
    expect(
      getContrastingTextColor("#FFFFFF", { opacity: 0.5, surfaceColor: "#202020" }),
    ).toBe("#FFFFFF");
  });
});
