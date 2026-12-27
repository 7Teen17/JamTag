import { useSongTagsSheet } from "@/src/components/SongTagsSheet";
import { ThemedText } from "@/src/components/default/themed-text";
import Divider from "@/src/components/Divider";
import HorizontalSongItem from "@/src/components/HorizontalSongItem";
import Tag from "@/src/components/tag";
import {
  confirmDeleteTag,
  useTagEditSheet,
} from "@/src/components/TagEditSheet";
import { useSongsByTag } from "@/src/hooks/useSongsByTag";
import { useTagSummaries } from "@/src/hooks/useTagSummaries";
import { formatDuration, songCountLabel } from "@/src/utils/format";
import { showMenu } from "@/src/utils/showMenu";
import { router, useLocalSearchParams } from "expo-router";
import { ChevronLeft, Ellipsis } from "lucide-react-native";
import { FlatList, StyleSheet, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function TagScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tagId = Number(id);
  const tag = useTagSummaries().find((summary) => summary.id === tagId);
  const songs = useSongsByTag(tagId);
  const { openSheet } = useSongTagsSheet();
  const { open: openTagEditor } = useTagEditSheet();
  const { bottom } = useSafeAreaInsets();

  const totalMs = songs.reduce((sum, song) => sum + (song.durationMs ?? 0), 0);

  const goBack = () => router.back();

  function openMenu() {
    if (!tag) return;
    showMenu(tag.name, [
      { label: "Edit Tag", onPress: () => openTagEditor(tag, goBack) },
      {
        label: "Delete Tag",
        destructive: true,
        onPress: () => confirmDeleteTag(tag, goBack),
      },
    ]);
  }

  return (
    <>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          activeOpacity={0.5}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Back to Library"
          onPress={goBack}
        >
          <ChevronLeft color="white" size={28} />
          <ThemedText type="bigText">Library</ThemedText>
        </TouchableOpacity>
        {tag && (
          <TouchableOpacity
            activeOpacity={0.5}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Tag options"
            onPress={openMenu}
          >
            <Ellipsis color="white" size={28} />
          </TouchableOpacity>
        )}
      </View>

      {tag ? (
        <>
          <View style={styles.hero}>
            <Tag type="large" value={tag.name} color={tag.color} />
            <ThemedText style={styles.meta}>
              {songCountLabel(songs.length)} • {formatDuration(totalMs)}
            </ThemedText>
          </View>
          <Divider />
          <FlatList
            data={songs}
            keyExtractor={(song) => song.providerTrackId}
            renderItem={({ item }) => (
              <HorizontalSongItem track={item} onPress={openSheet} />
            )}
            contentContainerStyle={[
              { paddingBottom: bottom + 16 },
              songs.length === 0 && styles.emptyList,
            ]}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <ThemedText style={styles.emptyText}>
                  No songs with this tag yet. Tag songs from Home or Search.
                </ThemedText>
              </View>
            }
          />
        </>
      ) : (
        <View style={styles.emptyState}>
          <ThemedText style={styles.emptyText}>
            This tag no longer exists.
          </ThemedText>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 4,
    paddingRight: 16,
    minHeight: 48,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
  },
  hero: {
    alignItems: "flex-start",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  meta: {
    color: "#8D8D8D",
    fontFamily: "UrbanistRegular",
    fontSize: 16,
  },
  emptyList: {
    flexGrow: 1,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 30,
  },
  emptyText: {
    color: "#8D8D8D",
    fontFamily: "UrbanistRegular",
    fontSize: 16,
    textAlign: "center",
  },
});
