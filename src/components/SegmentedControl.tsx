import { StyleSheet, TouchableOpacity, View } from "react-native";
import { ThemedText } from "./default/themed-text";

type SegmentedControlProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  selected: T;
  onChange: (value: T) => void;
  /** Read before each option by screen readers, e.g. "Sort by" → "Sort by A–Z". */
  accessibilityPrefix: string;
};

/** A row of options with exactly one selected, highlighted in green. */
export default function SegmentedControl<T extends string>({
  options,
  selected,
  onChange,
  accessibilityPrefix,
}: SegmentedControlProps<T>) {
  return (
    <View style={styles.container}>
      {options.map(({ value, label }) => (
        <TouchableOpacity
          key={value}
          accessibilityRole="button"
          accessibilityLabel={`${accessibilityPrefix} ${label}`}
          accessibilityState={{ selected: selected === value }}
          style={[styles.option, selected === value && styles.optionSelected]}
          onPress={() => onChange(value)}
        >
          <ThemedText type="tag" style={styles.text}>
            {label}
          </ThemedText>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    backgroundColor: "#272727",
    borderRadius: 8,
    padding: 2,
  },
  option: {
    minHeight: 26,
    justifyContent: "center",
    paddingHorizontal: 8,
    borderRadius: 5,
  },
  optionSelected: {
    backgroundColor: "#3FA46B",
  },
  text: {
    fontSize: 14,
  },
});
