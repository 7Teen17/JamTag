import { ThemedText } from "@/src/components/default/themed-text";
import Divider from "@/src/components/Divider";
import HorizontalSongItem from "@/src/components/HorizontalSongItem";
import SearchBar from "@/src/components/SearchBar";
import { useSongTagsSheet } from "@/src/components/SongTagsSheet";
import Tag from "@/src/components/tag";
import TagFilterHelpModal, {
  HIDE_FILTER_HELP_KEY,
} from "@/src/components/TagFilterHelpModal";
import { TAG_MODES, type TagMode } from "@/src/constants/tagModes";
import { getSongsFromTags } from "@/src/db/db";
import { useSpotifyAuth } from "@/src/hooks/auth/useSpotifyAuth";
import { useTagSummaries } from "@/src/hooks/useTagSummaries";
import type { SongTag } from "@/src/services/music/types";
import { formatDuration, songCountLabel } from "@/src/utils/format";
import { showMenu } from "@/src/utils/showMenu";
import * as Haptics from "expo-haptics";
import { useFocusEffect } from "expo-router";
import Storage from "expo-sqlite/kv-store";
import { Info } from "lucide-react-native";
import { useCallback, useRef, useState } from "react";
import {
  Alert,
  Linking,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { ScrollView } from "react-native-gesture-handler";

let hasShownFilterHelpThisSession = false;

const NO_FILTERS: Record<TagMode, SongTag[]> = { any: [], all: [], none: [] };

// A tap adds to "Songs with"; holding a tag offers the other two.
const HOLD_MODES = TAG_MODES.filter((mode) => mode.value !== "any");

export default function CreateScreen() {
  const [filterHelpVisible, setFilterHelpVisible] = useState(false);
  const [tagSearch, setTagSearch] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  // Tag summaries update whenever a tag or a song's tags change, so the jam
  // stays current after editing a song from this screen.
  const allTags = useTagSummaries();
  const { musicService, refresh } = useSpotifyAuth();
  const { openSheet } = useSongTagsSheet();
  const [isExporting, setIsExporting] = useState(false);
  const exportInProgressLock = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      async function showFilterHelpIfNeeded() {
        if (hasShownFilterHelpThisSession) return;

        let hidden = false;
        try {
          hidden = (await Storage.getItem(HIDE_FILTER_HELP_KEY)) === "true";
        } catch (error) {
          console.warn("Couldn't read the filter help preference.", error);
        }

        if (active && !hidden && !hasShownFilterHelpThisSession) {
          hasShownFilterHelpThisSession = true;
          setFilterHelpVisible(true);
        }
      }

      void showFilterHelpIfNeeded();

      return () => {
        active = false;
        setFilterHelpVisible(false);
      };
    }, []),
  );

  // Use the latest name and color of each filter tag, and drop deleted ones.
  const tagsById = new Map(allTags.map((tag) => [tag.id, tag]));
  const current = (tags: SongTag[]) =>
    tags.flatMap((tag) => tagsById.get(tag.id) ?? []);
  const activeFilters: Record<TagMode, SongTag[]> = {
    any: current(filters.any),
    all: current(filters.all),
    none: current(filters.none),
  };
  const usedIds = new Set(
    [...activeFilters.any, ...activeFilters.all, ...activeFilters.none].map(
      (tag) => tag.id,
    ),
  );
  const hasFilters = usedIds.size > 0;
  const ids = (tags: SongTag[]) => tags.map((tag) => tag.id);

  const songs = getSongsFromTags(
    ids(activeFilters.all),
    ids(activeFilters.none),
    ids(activeFilters.any),
  );
  const search = tagSearch.trim().toLowerCase();
  const moreTags = allTags.filter(
    (tag) =>
      !usedIds.has(tag.id) &&
      (!search || tag.name.toLowerCase().includes(search)),
  );
  const duration = formatDuration(
    songs.reduce((total, song) => total + (song.durationMs ?? 0), 0),
  );

  async function listen() {
    if (!musicService || !songs.length || exportInProgressLock.current) return;
    exportInProgressLock.current = true;
    setIsExporting(true);
    try {
      const token = await refresh();
      if (!token) throw new Error("Please sign in to Spotify again.");
      musicService.setAuthSession({ accessToken: token.accessToken });
      const playlist = await musicService.exportCurrentJam(songs);
      await Linking.openURL(playlist.url);
    } catch (error) {
      Alert.alert(
        "Couldn't open your jam",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      exportInProgressLock.current = false;
      setIsExporting(false);
    }
  }

  function addTag(mode: TagMode, tag: SongTag) {
    setFilters((previous) => ({
      ...previous,
      [mode]: [...previous[mode], tag],
    }));
    setTagSearch("");
  }

  function removeTag(mode: TagMode, tag: SongTag) {
    setFilters((previous) => ({
      ...previous,
      [mode]: previous[mode].filter((each) => each.id !== tag.id),
    }));
  }

  function clearFilters() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFilters(NO_FILTERS);
  }

  function chooseFilter(tag: SongTag) {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    showMenu(
      undefined,
      HOLD_MODES.map((mode) => ({
        label: `${mode.label} "${tag.name}"`,
        onPress: () => addTag(mode.value, tag),
      })),
    );
  }

  return (
    <>
      <View style={styles.header}>
        <ThemedText type="title" style={styles.title}>
          • Create
        </ThemedText>
        <TouchableOpacity
          style={styles.helpButton}
          activeOpacity={0.5}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Explain the filters"
          onPress={() => {
            hasShownFilterHelpThisSession = true;
            setFilterHelpVisible(true);
          }}
        >
          <Info color="white" size={26} />
        </TouchableOpacity>
      </View>
      <Divider />
      <View style={styles.filtersHeader}>
        <ThemedText style={styles.sectionNameText} type="bigText">
          Filters
        </ThemedText>
        {hasFilters && (
          <TouchableOpacity
            activeOpacity={0.5}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Clear all filters"
            onPress={clearFilters}
          >
            <ThemedText style={styles.clearText}>Clear</ThemedText>
          </TouchableOpacity>
        )}
      </View>
      {hasFilters ? (
        TAG_MODES.map(
          (mode) =>
            activeFilters[mode.value].length > 0 && (
              <TagRow
                key={mode.value}
                title={mode.label}
                tags={activeFilters[mode.value]}
                onTagPress={(tag) => removeTag(mode.value, tag)}
              />
            ),
        )
      ) : (
        <View style={styles.tagRow}>
          <ThemedText style={styles.noFiltersText}>None so far...</ThemedText>
        </View>
      )}
      <Divider />
      <SearchBar
        accessibilityLabel="Search tags"
        value={tagSearch}
        onChangeText={setTagSearch}
        placeholder="Search Tags"
      />
      <ScrollView
        style={styles.tagPicker}
        contentContainerStyle={styles.tagPickerContent}
        keyboardShouldPersistTaps="handled"
      >
        {moreTags.length === 0 ? (
          <ThemedText style={styles.emptyTagsText}>
            {search ? "No matching tags" : "No Tags Available"}
          </ThemedText>
        ) : (
          moreTags.map((tag) => (
            <Tag
              key={tag.id}
              value={tag.name}
              color={tag.color}
              type="large"
              addable
              onPress={() => {
                void Haptics.selectionAsync();
                addTag("any", tag);
              }}
              onLongPress={() => chooseFilter(tag)}
            />
          ))
        )}
      </ScrollView>
      {moreTags.length > 0 && (
        <ThemedText style={styles.hintText}>
          Tap to add · hold for Exclude or Require
        </ThemedText>
      )}
      {/*hide artists section for now <Divider />
      <View style={styles.artistContainer}>
        <ThemedText type="bigText">Artists</ThemedText>
        <View
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
          }}
        >
          <ThemedText>All Artists Selected</ThemedText>
          <ChevronRight color="white" />
        </View>
      </View>*/}
      <Divider />
      <View style={styles.jamHeader}>
        <ThemedText type="subtitle" style={styles.sectionNameText}>
          Your Jam
        </ThemedText>
        <ThemedText style={styles.jamStats}>
          {songCountLabel(songs.length)} • {duration}
        </ThemedText>
      </View>
      {hasFilters && songs.length === 0 ? (
        <View style={styles.emptyState}>
          <ThemedText style={styles.emptyText}>
            No songs match these filters
          </ThemedText>
          <TouchableOpacity
            style={styles.emptyButton}
            activeOpacity={0.5}
            accessibilityRole="button"
            onPress={clearFilters}
          >
            <ThemedText type="subtitle">Clear filters</ThemedText>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView>
          {songs.map((song) => (
            <HorizontalSongItem
              key={song.providerTrackId}
              track={song}
              onPress={openSheet}
            />
          ))}
        </ScrollView>
      )}
      <TouchableOpacity
        style={[
          styles.createButton,
          (!musicService || !songs.length || isExporting) &&
            styles.createButtonDisabled,
        ]}
        activeOpacity={0.5}
        disabled={!musicService || !songs.length || isExporting}
        onPress={listen}
      >
        <ThemedText style={styles.createButtonText} type="subtitle">
          {isExporting ? "Preparing Jam…" : "Listen"}
        </ThemedText>
      </TouchableOpacity>
      <TagFilterHelpModal
        visible={filterHelpVisible}
        onClose={() => setFilterHelpVisible(false)}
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
  helpButton: {
    padding: 4,
  },
  sectionNameText: {
    marginLeft: 10,
    marginVertical: 5,
  },
  filtersHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingRight: 16,
  },
  clearText: {
    color: "#3FA46B",
    fontSize: 16,
  },
  hintText: {
    color: "#727272",
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  tagRow: {
    flexDirection: "row",
    alignItems: "center",
    height: 44,
    flexShrink: 0,
  },
  noFiltersText: {
    color: "#727272",
    paddingLeft: 10,
  },
  tagRowName: {
    width: 90,
    paddingLeft: 10,
    fontSize: 14,
  },
  tagRowScroll: {
    flex: 1,
  },
  tagRowScrollContent: {
    alignItems: "center",
    gap: 8,
  },
  emptyTagsText: {
    color: "#727272",
    flex: 1,
    textAlign: "center",
  },
  // About three rows of tags before the picker scrolls.
  tagPicker: {
    maxHeight: 128,
    flexGrow: 0,
    flexShrink: 0,
    marginVertical: 10,
  },
  tagPickerContent: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 10,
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
  artistContainer: {
    display: "flex",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginHorizontal: 10,
  },
  jamHeader: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  jamStats: {
    marginTop: 3,
  },
  createButton: {
    margin: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "#3FA46B",
  },
  createButtonDisabled: {
    opacity: 0.5,
  },
  createButtonText: {
    textAlign: "center",
  },
});

function TagRow({
  title,
  tags,
  onTagPress,
}: {
  title: string;
  tags: SongTag[];
  onTagPress: (tag: SongTag) => void;
}) {
  return (
    <View style={styles.tagRow}>
      <ThemedText style={styles.tagRowName} type="bigText">
        {title}
      </ThemedText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tagRowScroll}
        contentContainerStyle={styles.tagRowScrollContent}
      >
        {tags.map((tag) => (
          <Tag
            key={tag.id}
            value={tag.name}
            color={tag.color}
            type="large"
            removeable
            onPress={() => onTagPress(tag)}
          />
        ))}
      </ScrollView>
    </View>
  );
}
