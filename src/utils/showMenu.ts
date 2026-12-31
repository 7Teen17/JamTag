import { ActionSheetIOS, Alert, Platform } from "react-native";

export type MenuOption = {
  label: string;
  onPress: () => void;
  destructive?: boolean;
};

/**
 * Shows a list of actions with a Cancel button: an action sheet on iOS, an
 * alert on Android. Android alerts show at most three buttons, Cancel
 * included, so pass no more than two options. Leave out the title when the
 * options say everything.
 */
export function showMenu(title: string | undefined, options: MenuOption[]) {
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options: [...options.map((option) => option.label), "Cancel"],
        destructiveButtonIndex: options.flatMap((option, index) =>
          option.destructive ? [index] : [],
        ),
        cancelButtonIndex: options.length,
        userInterfaceStyle: "dark",
      },
      (index) => options[index]?.onPress(),
    );
  } else {
    // Android hides an empty title.
    Alert.alert(title ?? "", undefined, [
      ...options.map((option) => ({
        text: option.label,
        style: option.destructive ? ("destructive" as const) : undefined,
        onPress: option.onPress,
      })),
      { text: "Cancel", style: "cancel" },
    ]);
  }
}
