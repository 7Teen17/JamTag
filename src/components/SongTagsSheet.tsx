import {
  BottomSheetFooter,
  BottomSheetFooterProps,
  BottomSheetModal,
  BottomSheetView,
} from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createTag, getAllTags, setTag } from "../db/db";
import { useSongTags } from "../hooks/useSongTags";
import { DEFAULT_TRACK, MusicTrack } from "../services/music/types";
import Divider from "./Divider";
import HorizontalSongItem from "./HorizontalSongItem";
import SearchBar from "./SearchBar";
import SheetBackdrop from "./SheetBackdrop";
import { ThemedText } from "./default/themed-text";
import Tag from "./tag";

type SongTagsSheetContextValue = {
  openSheet: (track: MusicTrack) => void;
  closeSheet: () => void;
};

const SongTagsSheetContext = createContext<SongTagsSheetContextValue | null>(
  null,
);

export function useSongTagsSheet() {
  const context = useContext(SongTagsSheetContext);

  if (!context) {
    throw new Error(
      "useSongTagsSheet must be used inside SongTagsSheetProvider",
    );
  }

  return context;
}

export default function SongTagsSheetProvider({ children }: PropsWithChildren) {
  const bottomSheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ["60%", "90%"], []);
  const [track, setTrack] = useState<MusicTrack>(DEFAULT_TRACK);
  const [tagSearch, setTagSearch] = useState("");

  const closeSheet = useCallback(() => {
    bottomSheetRef.current?.dismiss();
  }, []);

  const openSheet = useCallback((providedTrack: MusicTrack) => {
    setTrack(providedTrack);
    bottomSheetRef.current?.present();
  }, []);

  const contextValue = useMemo(
    () => ({ openSheet, closeSheet }),
    [openSheet, closeSheet],
  );
  const tags = useSongTags(track.providerTrackId);
  const normalizedSearch = tagSearch.trim().toLowerCase();
  const suggestions = getAllTags().filter(
    (tag) =>
      !tags.some((selected) => selected.id === tag.id) &&
      (!normalizedSearch || tag.name.toLowerCase().includes(normalizedSearch)),
  );

  return (
    <SongTagsSheetContext.Provider value={contextValue}>
      {children}

      <BottomSheetModal
        ref={bottomSheetRef}
        snapPoints={snapPoints}
        enableDynamicSizing={false}
        enablePanDownToClose
        backgroundStyle={{ backgroundColor: "#202020" }}
        handleIndicatorStyle={{ backgroundColor: "#adadad" }}
        footerComponent={(props) => <Footer {...props} onSave={closeSheet} />}
        backdropComponent={SheetBackdrop}
        onDismiss={() => setTagSearch("")}
      >
        <BottomSheetView>
          <ThemedText type="title" style={styles.editTagsText}>
            Edit Tags
          </ThemedText>
          <HorizontalSongItem track={track} />
          <Divider />
          <View
            style={{
              margin: 5,
              marginBottom: 15,
            }}
          >
            <ThemedText style={styles.tagsText}>TAGS</ThemedText>
            <View style={styles.tagContainer}>
              {tags.map((val) => (
                <Tag
                  key={val.id}
                  value={val.name}
                  color={val.color}
                  type="large"
                  removeable
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setTag(track, val.id, false);
                  }}
                />
              ))}
              {tags.length == 0 && (
                <View style={{ width: "100%" }}>
                  <ThemedText
                    style={[styles.tagsText, { textAlign: "center" }]}
                  >
                    No Tags Found
                  </ThemedText>
                </View>
              )}
            </View>
          </View>
          <Divider />
          {/* Search bar */}
          <SearchBar
            bottomSheet
            accessibilityLabel="Search or create tags"
            value={tagSearch}
            onChangeText={(search) => {
              setTagSearch(search);
            }}
            placeholder="Search or Create Tags"
          />
          <View style={{ margin: 5 }}>
            <ThemedText style={styles.tagsText}>SUGGESTIONS</ThemedText>
            <View style={styles.tagContainer}>
              {suggestions.map((tag) => (
                <Tag
                  key={tag.id}
                  type="large"
                  value={tag.name}
                  color={tag.color}
                  addable
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setTag(track, tag.id, true);
                    setTagSearch("");
                  }}
                />
              ))}
              {tagSearch.trim() && suggestions.length === 0 && (
                <Tag
                  type="large"
                  value={`Click to create '${tagSearch}'`}
                  addable
                  onPress={() => {
                    void Haptics.selectionAsync();
                    const tag = createTag(tagSearch);
                    setTag(track, tag.id, true);
                    setTagSearch("");
                  }}
                />
              )}
            </View>
          </View>
        </BottomSheetView>
      </BottomSheetModal>
    </SongTagsSheetContext.Provider>
  );
}

type FooterProps = BottomSheetFooterProps & {
  onSave: () => void;
};

function Footer({ animatedFooterPosition, onSave }: FooterProps) {
  const { bottom: bottomSafeArea } = useSafeAreaInsets();

  return (
    <BottomSheetFooter
      bottomInset={bottomSafeArea}
      animatedFooterPosition={animatedFooterPosition}
    >
      <TouchableOpacity style={styles.saveButton} onPress={onSave}>
        <ThemedText type="title">Done</ThemedText>
      </TouchableOpacity>
    </BottomSheetFooter>
  );
}

const styles = StyleSheet.create({
  editTagsText: {
    width: "auto",
    textAlign: "center",
    color: "#878787",
  },
  saveButton: {
    width: "auto",
    height: 50,
    borderRadius: 10,
    backgroundColor: "#3FA46B",
    margin: 5,
    marginLeft: 10,
    marginRight: 10,
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
  },
  tagContainer: {
    display: "flex",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tagsText: {
    color: "#7e7e7e",
    fontFamily: "UrbanistBold",
    fontSize: 14,
    marginBottom: 5,
  },
});
