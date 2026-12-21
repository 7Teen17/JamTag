import { ThemedText } from "@/src/components/default/themed-text";
import Divider from "@/src/components/Divider";
import HorizontalSongItem from "@/src/components/HorizontalSongItem";
import SearchBar from "@/src/components/SearchBar";
import SegmentedControl from "@/src/components/SegmentedControl";
import Tag from "@/src/components/tag";
import TagFilterHelpModal, {
  HIDE_FILTER_HELP_KEY,
} from "@/src/components/TagFilterHelpModal";
import { getAllTags, getSongsFromTags } from "@/src/db/db";
import { useSpotifyAuth } from "@/src/hooks/auth/useSpotifyAuth";
import type { SongTag } from "@/src/services/music/types";
import { formatDuration, songCountLabel } from "@/src/utils/format";
import { useFocusEffect } from "expo-router";
import Storage from "expo-sqlite/kv-store";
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

const TAG_MODES = [
  { value: "any", label: "Include" },
  { value: "all", label: "Required" },
  { value: "none", label: "Exclude" },
] as const;

export default function CreateScreen() {
  const [filterHelpVisible, setFilterHelpVisible] = useState(false);
  const [tagSearch, setTagSearch] = useState("");
  const [selectedTags, setSelectedTags] = useState<SongTag[]>([]);
  const [anyOfTags, setAnyOfTags] = useState<SongTag[]>([]);
  const [excludedTags, setExcludedTags] = useState<SongTag[]>([]);
  const [tagMode, setTagMode] = useState<"all" | "any" | "none">("any");
  const [allTags, setAllTags] = useState<SongTag[]>([]);
  const { musicService, refresh } = useSpotifyAuth();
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

  useFocusEffect(
    useCallback(() => {
      const latestTags = getAllTags();

      const tagsById = new Map(latestTags.map((tag) => [tag.id, tag]));

      function reconcileTags(previous: SongTag[]): SongTag[] {
        return previous.flatMap((oldTag) => {
          const currentTag = tagsById.get(oldTag.id);

          return currentTag ? [currentTag] : [];
        });
      }

      setAllTags(latestTags);

      setSelectedTags(reconcileTags);
      setAnyOfTags(reconcileTags);
      setExcludedTags(reconcileTags);
    }, []),
  );

  const songs = getSongsFromTags(
    selectedTags.map((tag) => tag.id),
    excludedTags.map((tag) => tag.id),
    anyOfTags.map((tag) => tag.id),
  );
  const moreTags = allTags.filter(
    (tag) =>
      !selectedTags.some((selected) => selected.id === tag.id) &&
      !anyOfTags.some((selected) => selected.id === tag.id) &&
      !excludedTags.some((excluded) => excluded.id === tag.id) &&
      (!tagSearch.trim() ||
        tag.name.toLowerCase().includes(tagSearch.trim().toLowerCase())),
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

  const toggleSelectedTag = useCallback((tag: SongTag) => {
    setSelectedTags((tags) =>
      tags.some((eachTag) => eachTag.id === tag.id)
        ? tags.filter((eachTag) => eachTag.id !== tag.id)
        : [...tags, tag],
    );
    setTagSearch("");
  }, []);

  const toggleExcludedTag = useCallback((tag: SongTag) => {
    setExcludedTags((tags) =>
      tags.some((eachTag) => eachTag.id === tag.id)
        ? tags.filter((eachTag) => eachTag.id !== tag.id)
        : [...tags, tag],
    );
    setTagSearch("");
  }, []);

  const toggleAnyOfTag = useCallback((tag: SongTag) => {
    setAnyOfTags((tags) =>
      tags.some((eachTag) => eachTag.id === tag.id)
        ? tags.filter((eachTag) => eachTag.id !== tag.id)
        : [...tags, tag],
    );
    setTagSearch("");
  }, []);

  const addTag = {
    all: toggleSelectedTag,
    any: toggleAnyOfTag,
    none: toggleExcludedTag,
  }[tagMode];
  return (
    <>
      <ThemedText type="title" style={{ fontSize: 40, paddingLeft: 10 }}>
        • Create
      </ThemedText>
      <Divider />
      <SearchBar
        accessibilityLabel="Search tags"
        value={tagSearch}
        onChangeText={(search) => {
          setTagSearch(search);
        }}
        placeholder="Search Tags"
      />
      {/*
      <TouchableOpacity
        style={styles.filterHelpButton}
        accessibilityRole="button"
        accessibilityLabel="Explain Include, Required, and Exclude filters"
        onPress={() => {
          hasShownFilterHelpThisSession = true;
          setFilterHelpVisible(true);
        }}
      >
        <Info size={20} color="#ECEDEE" />
      </TouchableOpacity>
      */}
      <TagRow
        title="Include"
        tags={anyOfTags}
        emptyText="No Tags Selected"
        onTagPress={toggleAnyOfTag}
      />
      <TagRow
        title="Required"
        tags={selectedTags}
        emptyText="No Tags Selected"
        onTagPress={toggleSelectedTag}
      />
      <TagRow
        title="Exclude"
        tags={excludedTags}
        emptyText="No Tags Excluded"
        onTagPress={toggleExcludedTag}
      />
      <Divider />
      {/*More Tags Section */}
      <View style={styles.moreTagsHeader}>
        <ThemedText style={styles.sectionNameText} type="bigText">
          More Tags
        </ThemedText>
        <View style={styles.addToControl}>
          <ThemedText>Add to</ThemedText>
          <SegmentedControl
            options={TAG_MODES}
            selected={tagMode}
            onChange={setTagMode}
            accessibilityPrefix="Add tags to"
          />
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tagScroll}
        contentContainerStyle={styles.tagScrollContent}
      >
        {moreTags.length === 0 ? (
          <ThemedText
            style={{ color: "#727272", flex: 1, textAlign: "center" }}
          >
            No Tags Available
          </ThemedText>
        ) : (
          moreTags.map((tag) => (
            <Tag
              key={tag.id}
              value={tag.name}
              color={tag.color}
              type="large"
              addable
              onPress={() => addTag(tag)}
            />
          ))
        )}
      </ScrollView>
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
      <View
        style={{
          display: "flex",
          flexDirection: "row",
          gap: 10,
          alignItems: "center",
        }}
      >
        <ThemedText type="subtitle" style={styles.sectionNameText}>
          Your Jam
        </ThemedText>
        <ThemedText style={{ marginTop: 3 }}>
          {songCountLabel(songs.length)} • {duration}
        </ThemedText>
      </View>
      <ScrollView>
        {songs.map((song) => (
          <HorizontalSongItem key={song.providerTrackId} track={song} />
        ))}
      </ScrollView>
      <TouchableOpacity
        style={[
          styles.createButton,
          (!musicService || !songs.length || isExporting) && { opacity: 0.5 },
        ]}
        activeOpacity={0.5}
        disabled={!musicService || !songs.length || isExporting}
        onPress={listen}
      >
        <ThemedText style={{ textAlign: "center" }} type="subtitle">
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
  filterHelpButton: {
    paddingHorizontal: 8,
  },
  sectionNameText: {
    marginLeft: 10,
    marginVertical: 5,
  },
  moreTagsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    paddingRight: 10,
  },
  addToControl: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  tagRow: {
    flexDirection: "row",
    alignItems: "center",
    height: 44,
    flexShrink: 0,
  },
  tagRowName: {
    width: 90,
    paddingLeft: 10,
    paddingRight: 8,
    fontSize: 14,
  },
  tagRowScroll: {
    flex: 1,
  },
  tagRowScrollContent: {
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
  },
  emptyTagsText: {
    color: "#727272",
  },
  tagScroll: {
    minHeight: 36,
    flexGrow: 0,
    flexShrink: 0,
    marginVertical: 10,
  },
  tagScrollContent: {
    gap: 8,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  artistContainer: {
    display: "flex",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginHorizontal: 10,
  },
  createButton: {
    margin: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "#3FA46B",
  },
});

function TagRow({
  title,
  tags,
  emptyText,
  onTagPress,
}: {
  title: string;
  tags: SongTag[];
  emptyText: string;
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
        {tags.length === 0 ? (
          <ThemedText style={styles.emptyTagsText}>{emptyText}</ThemedText>
        ) : (
          tags.map((tag) => (
            <Tag
              key={tag.id}
              value={tag.name}
              color={tag.color}
              type="large"
              removeable
              onPress={() => onTagPress(tag)}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}
