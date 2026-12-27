import { showMenu } from "@/src/utils/showMenu";
import { ActionSheetIOS, Alert, Platform } from "react-native";

function makeOptions() {
  const edit = jest.fn();
  const remove = jest.fn();
  const options = [
    { label: "Edit", onPress: edit },
    { label: "Delete", destructive: true, onPress: remove },
  ];
  return { edit, remove, options };
}

describe("showMenu", () => {
  afterEach(() => jest.restoreAllMocks());

  it("shows an action sheet on iOS and runs the chosen option", () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const sheet = jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation(() => {});
    const { edit, remove, options } = makeOptions();

    showMenu("chill", options);

    const [config, choose] = sheet.mock.calls[0];
    expect(config).toMatchObject({
      title: "chill",
      options: ["Edit", "Delete", "Cancel"],
      destructiveButtonIndex: [1],
      cancelButtonIndex: 2,
    });
    choose(1);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(edit).not.toHaveBeenCalled();
  });

  it("does nothing when Cancel is chosen on iOS", () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const sheet = jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation(() => {});
    const { edit, remove, options } = makeOptions();

    showMenu("chill", options);
    sheet.mock.calls[0][1](2);

    expect(edit).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it("shows an alert on Android with Cancel last", () => {
    jest.replaceProperty(Platform, "OS", "android");
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const { edit, options } = makeOptions();

    showMenu("chill", options);

    const [title, , buttons = []] = alert.mock.calls[0];
    expect(title).toBe("chill");
    expect(buttons.map((button) => [button.text, button.style])).toEqual([
      ["Edit", undefined],
      ["Delete", "destructive"],
      ["Cancel", "cancel"],
    ]);
    buttons[0].onPress?.();
    expect(edit).toHaveBeenCalledTimes(1);
  });
});
