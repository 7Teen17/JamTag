import { ThemedText } from "@/src/components/default/themed-text";
import Divider from "@/src/components/Divider";
import SearchBar from "@/src/components/SearchBar";
import SegmentedControl from "@/src/components/SegmentedControl";
import { useTagEditSheet } from "@/src/components/TagEditSheet";
import TagTile from "@/src/components/TagTile";
import { useTagSummaries } from "@/src/hooks/useTagSummaries";
import type { TagSummary } from "@/src/services/music/types";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import {
  FlatList,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

const SIDE_PADDING = 10;
const GAP = 10;

type SortMode = "songs" | "name" | "recent";

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: "songs", label: "Most songs" },
  { value: "name", label: "A–Z" },
  { value: "recent", label: "Recent" },
];

const byName = (a: TagSummary, b: TagSummary) => a.name.localeCompare(b.name);

const COMPARE: Record<SortMode, (a: TagSummary, b: TagSummary) => number> = {
  songs: (a, b) => b.songCount - a.songCount || byName(a, b),
  name: byName,
  recent: (a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0) || byName(a, b),
};

export default function LibraryScreen() {
  const tags = useTagSummaries();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortMode>("songs");
  const { open: openTagEditor } = useTagEditSheet();
  const { width } = useWindowDimensions();
  const tileWidth = (width - SIDE_PADDING * 2 - GAP) / 2;

  const query = search.trim().toLowerCase();
  const visibleTags = tags
    .filter((tag) => tag.name.includes(query))
    .sort(COMPARE[sort]);

  function openTag(tag: TagSummary) {
    router.push({ pathname: "/tag/[id]", params: { id: String(tag.id) } });
  }

  return (
    <>
      <View style={styles.header}>
        <ThemedText type="title" style={styles.title}>
          • Library
        </ThemedText>
        <TouchableOpacity
          style={styles.newButton}
          activeOpacity={0.5}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="New tag"
          onPress={() => openTagEditor()}
        >
          <Plus color="white" size={28} />
        </TouchableOpacity>
      </View>
      <Divider />

      {tags.length > 0 && (
        <>
          <SearchBar
            accessibilityLabel="Search tags"
            placeholder="Search Tags"
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
          />
          <View style={styles.sortRow}>
            <ThemedText>Sort</ThemedText>
            <SegmentedControl
              options={SORT_OPTIONS}
              selected={sort}
              onChange={setSort}
              accessibilityPrefix="Sort by"
            />
          </View>
        </>
      )}

      <FlatList
        data={visibleTags}
        keyExtractor={(tag) => String(tag.id)}
        numColumns={2}
        columnWrapperStyle={styles.column}
        contentContainerStyle={[
          styles.grid,
          visibleTags.length === 0 && styles.emptyGrid,
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={({ item }) => (
          <TagTile
            tag={item}
            width={tileWidth}
            onPress={() => openTag(item)}
            onLongPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              openTagEditor(item);
            }}
          />
        )}
        ListEmptyComponent={
          tags.length === 0 ? (
            <View style={styles.emptyState}>
              <ThemedText type="subtitle">No tags yet</ThemedText>
              <ThemedText style={styles.emptyText}>
                Create a tag here, or tag a song from Home or Search.
              </ThemedText>
              <TouchableOpacity
                style={styles.emptyButton}
                activeOpacity={0.5}
                accessibilityRole="button"
                onPress={() => openTagEditor()}
              >
                <ThemedText type="subtitle">New Tag</ThemedText>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <ThemedText style={styles.emptyText}>
                No tags match “{search.trim()}”
              </ThemedText>
            </View>
          )
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingRight: 16,
  },
  title: {
    fontSize: 40,
    paddingLeft: 10,
  },
  newButton: {
    padding: 4,
  },
  sortRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: SIDE_PADDING,
    marginTop: 8,
    marginBottom: 12,
  },
  grid: {
    paddingHorizontal: SIDE_PADDING,
    paddingBottom: 20,
    gap: GAP,
  },
  emptyGrid: {
    flexGrow: 1,
  },
  column: {
    gap: GAP,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 30,
  },
  emptyText: {
    color: "#8D8D8D",
    fontFamily: "UrbanistRegular",
    fontSize: 16,
    textAlign: "center",
  },
  emptyButton: {
    marginTop: 6,
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 10,
    backgroundColor: "#3FA46B",
  },
});
