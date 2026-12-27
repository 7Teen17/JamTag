import { Pencil, Plus, X } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { getContrastingTextColor } from "../utils/color";
import { ThemedText } from "./default/themed-text";

type TagProps = {
  value: string;
  color?: string;
  type?: "regular" | "large" | "explicit";
  removeable?: boolean;
  addable?: boolean;
  editable?: boolean;
  truncate?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
};

export default function Tag({
  value,
  color = "#5b5b5b",
  type,
  removeable,
  addable,
  editable,
  truncate = false,
  onPress,
  onLongPress,
}: TagProps) {
  const isLarge = type ? type === "large" : false;
  const isExplicit = type === "explicit";
  const background = isExplicit ? "#777777" : color;
  const foreground = isExplicit
    ? "#FFFFFF"
    : getContrastingTextColor(
        background,
        addable ? { opacity: 0.5, surfaceColor: "#202020" } : undefined,
      );
  return (
    <Pressable
      style={[
        styles.container,
        truncate && styles.truncatedContainer,
        { backgroundColor: color },
        isExplicit && styles.explicitContainer,
        addable && styles.addableContainer,
        addable && {
          backgroundColor: `${background}80`,
          borderColor: foreground,
        },
      ]}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityLabel={truncate ? value : undefined}
    >
      <ThemedText
        type="tag"
        numberOfLines={truncate ? 1 : undefined}
        ellipsizeMode="tail"
        style={[
          isLarge
            ? styles.largeText
            : isExplicit
              ? styles.explicitText
              : styles.text,
          { color: foreground },
          truncate && styles.truncatedText,
        ]}
      >
        {value}
      </ThemedText>
      {type == "large" && (
        <View style={{ paddingHorizontal: 5 }}>
          {removeable && <X color={foreground} size={14} strokeWidth={3} />}
          {addable && <Plus color={foreground} size={14} strokeWidth={3} />}
          {editable && <Pencil color={foreground} size={17} />}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  truncatedContainer: {
    flexShrink: 1,
    minWidth: 0,
  },
  truncatedText: {
    flexShrink: 1,
    minWidth: 0,
  },
  container: {
    borderRadius: 5,
    alignItems: "center",
    alignSelf: "flex-start",
    flexDirection: "row",
    alignContent: "center",
    maxWidth: "100%",
  },
  addableContainer: {
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "white",
  },
  explicitContainer: {
    backgroundColor: "#777777",
    borderRadius: 3,
  },
  text: {
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  largeText: {
    flexShrink: 1,
    fontSize: 20,
    paddingLeft: 10,
    paddingVertical: 4,
  },
  explicitText: {
    color: "white",
    fontSize: 10,
    fontFamily: "UrbanistBold",
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
});
