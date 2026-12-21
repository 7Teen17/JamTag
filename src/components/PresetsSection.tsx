import { Play, Plus } from "lucide-react-native";
import {
  Alert,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { ThemedText } from "./default/themed-text";
import Tag from "./tag";
import { formatDuration, songCountLabel } from "../utils/format";

// Design only: export presets aren't built yet, so this shows placeholder
// presets and every button just says "coming soon".
// TODO: load saved presets, compute their songs with getSongsFromTags, and
// export through musicService.exportCurrentJam.
type PresetPreview = {
  name: string;
  tags: { name: string; color: string; excluded?: boolean }[];
  songCount: number;
  durationMs: number;
};

const PLACEHOLDER_PRESETS: PresetPreview[] = [
  {
    name: "Late Night Drive",
    tags: [
      { name: "driving", color: "#2563EB" },
      { name: "mellow", color: "#16A34A" },
    ],
    songCount: 24,
    durationMs: 86 * 60_000,
  },
  {
    name: "Gym",
    tags: [
      { name: "workout", color: "#DC2626" },
      { name: "acoustic", color: "#EA580C", excluded: true },
    ],
    songCount: 41,
    durationMs: 138 * 60_000,
  },
  {
    name: "Sunday Morning",
    tags: [{ name: "acoustic", color: "#EA580C" }],
    songCount: 12,
    durationMs: 44 * 60_000,
  },
];

function comingSoon() {
  Alert.alert("Coming soon", "Saving and exporting presets isn't ready yet.");
}

export default function PresetsSection() {
  return (
    <View>
      <View style={styles.header}>
        <ThemedText type="bigText">Presets</ThemedText>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {PLACEHOLDER_PRESETS.map((preset) => (
          <View key={preset.name} style={styles.card}>
            <ThemedText type="title" style={styles.name} numberOfLines={1}>
              {preset.name}
            </ThemedText>
            <View style={styles.tags}>
              {preset.tags.map((tag) =>
                tag.excluded ? (
                  <Tag
                    key={tag.name}
                    value={`not ${tag.name}`}
                    color="#3A3A3A"
                  />
                ) : (
                  <Tag key={tag.name} value={tag.name} color={tag.color} />
                ),
              )}
            </View>
            <ThemedText type="smallText" style={styles.meta}>
              {songCountLabel(preset.songCount)} •{" "}
              {formatDuration(preset.durationMs)}
            </ThemedText>
            <TouchableOpacity
              style={styles.listenButton}
              activeOpacity={0.5}
              accessibilityRole="button"
              accessibilityLabel={`Listen to ${preset.name}`}
              onPress={comingSoon}
            >
              <Play size={14} color="white" fill="white" />
              <ThemedText style={styles.listenText}>Listen</ThemedText>
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity
          style={[styles.card, styles.newCard]}
          activeOpacity={0.5}
          accessibilityRole="button"
          accessibilityLabel="New preset"
          onPress={comingSoon}
        >
          <Plus size={28} color="#8D8D8D" />
          <ThemedText style={styles.newText}>New Preset</ThemedText>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    padding: 5,
    paddingLeft: 10,
  },
  row: {
    gap: 10,
    paddingHorizontal: 10,
  },
  card: {
    width: 170,
    minHeight: 140,
    padding: 10,
    borderRadius: 15,
    backgroundColor: "#1F1F1F",
    borderColor: "#302F2F",
    borderWidth: 1,
  },
  name: {
    fontSize: 17,
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    marginTop: 6,
  },
  meta: {
    marginTop: 6,
  },
  listenButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 32,
    marginTop: "auto",
    borderRadius: 12,
    backgroundColor: "#3FA46B",
  },
  listenText: {
    fontFamily: "UrbanistBold",
    fontSize: 14,
  },
  newCard: {
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "transparent",
    borderStyle: "dashed",
    borderColor: "#4A4A4A",
    borderWidth: 2,
  },
  newText: {
    color: "#8D8D8D",
    fontFamily: "UrbanistRegular",
    fontSize: 14,
  },
});
