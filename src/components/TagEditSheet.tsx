import {
  BottomSheetModal,
  BottomSheetTextInput,
  BottomSheetView,
} from "@gorhom/bottom-sheet";
import { Palette } from "lucide-react-native";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import ColorPicker, { HueSlider, Panel1 } from "reanimated-color-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  createTag,
  deleteTag,
  randomTagColor,
  tagColors,
  updateTag,
} from "../db/db";
import type { SongTag } from "../services/music/types";
import { getContrastingTextColor } from "../utils/color";
import { ThemedText } from "./default/themed-text";
import SheetBackdrop from "./SheetBackdrop";
import Tag from "./tag";

type TagEditSheetContextValue = {
  /**
   * Opens the sheet to edit `tag`, or to create a new tag when omitted.
   * `onDeleted` runs if the tag is deleted from the sheet, e.g. to leave its page.
   */
  open: (tag?: SongTag, onDeleted?: () => void) => void;
};

const TagEditSheetContext = createContext<TagEditSheetContextValue | null>(
  null,
);

export function useTagEditSheet() {
  const context = useContext(TagEditSheetContext);

  if (!context) {
    throw new Error("useTagEditSheet must be used inside TagEditSheetProvider");
  }

  return context;
}

/** Asks before deleting `tag`, then deletes it and calls `onDeleted`. */
export function confirmDeleteTag(tag: SongTag, onDeleted?: () => void) {
  Alert.alert(
    `Delete “${tag.name}”?`,
    "This removes the tag from all songs. Your songs will stay in your library. This can’t be undone.",
    [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          try {
            deleteTag(tag.id);
            onDeleted?.();
          } catch (error) {
            Alert.alert(
              "Couldn't delete tag",
              error instanceof Error ? error.message : "Please try again.",
            );
          }
        },
      },
    ],
  );
}

const SHEET_BACKGROUND = "#202020";

/** Creates, renames, recolors and deletes tags. Open it with `useTagEditSheet().open()`. */
export default function TagEditSheetProvider({ children }: PropsWithChildren) {
  const sheetRef = useRef<BottomSheetModal>(null);
  const onDeletedRef = useRef<(() => void) | undefined>(undefined);
  const { bottom } = useSafeAreaInsets();
  // null while creating a new tag.
  const [editing, setEditing] = useState<SongTag | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState(tagColors[0]);
  const [pickerOpen, setPickerOpen] = useState(false);
  // The picker starts from this color, so it isn't reset while dragging.
  const [pickerStart, setPickerStart] = useState(tagColors[0]);

  const open = useCallback((tag?: SongTag, onDeleted?: () => void) => {
    const startColor = tag?.color ?? randomTagColor();
    onDeletedRef.current = onDeleted;
    setEditing(tag ? { id: tag.id, name: tag.name, color: tag.color } : null);
    setName(tag?.name ?? "");
    setColor(startColor);
    setPickerStart(startColor);
    setPickerOpen(false);
    sheetRef.current?.present();
  }, []);

  const contextValue = useMemo(() => ({ open }), [open]);

  const close = () => sheetRef.current?.dismiss();
  const isCustomColor = !tagColors.includes(color.toUpperCase());
  const canSave = name.trim().length > 0;

  function save() {
    if (!canSave) return;
    try {
      if (editing) {
        updateTag({ id: editing.id, name, color });
      } else {
        createTag(name, color);
      }
      close();
    } catch (error) {
      Alert.alert(
        editing ? "Couldn't update tag" : "Couldn't create tag",
        error instanceof Error ? error.message : "Please try again.",
      );
    }
  }

  function confirmDelete() {
    if (!editing) return;
    confirmDeleteTag(editing, () => {
      close();
      onDeletedRef.current?.();
    });
  }

  function toggleCustomColor() {
    if (!pickerOpen) setPickerStart(color);
    setPickerOpen(!pickerOpen);
  }

  return (
    <TagEditSheetContext.Provider value={contextValue}>
      {children}

      <BottomSheetModal
        ref={sheetRef}
        backdropComponent={SheetBackdrop}
        backgroundStyle={{ backgroundColor: SHEET_BACKGROUND }}
        handleIndicatorStyle={{ backgroundColor: "#adadad" }}
        // Dragging inside the sheet moves the color picker, not the sheet.
        enableContentPanningGesture={false}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        android_keyboardInputMode="adjustResize"
      >
        <BottomSheetView
          style={[styles.content, { paddingBottom: bottom + 16 }]}
        >
          <ThemedText type="title" style={styles.title}>
            {editing ? "Edit Tag" : "New Tag"}
          </ThemedText>

          <View style={styles.preview}>
            <Tag
              type="large"
              value={name.trim().toLowerCase() || "tag name"}
              color={color}
            />
          </View>

          <BottomSheetTextInput
            style={styles.nameInput}
            value={name}
            onChangeText={setName}
            placeholder="Tag name"
            placeholderTextColor="#7a7a7a"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={save}
            accessibilityLabel="Tag name"
          />

          <View style={styles.swatches}>
            {tagColors.map((swatch) => (
              <Swatch
                key={swatch}
                color={swatch}
                selected={!isCustomColor && color.toUpperCase() === swatch}
                onPress={() => {
                  setColor(swatch);
                  setPickerOpen(false);
                }}
              />
            ))}
            <Swatch
              color={isCustomColor ? color : "#3A3A3A"}
              selected={isCustomColor || pickerOpen}
              onPress={toggleCustomColor}
              accessibilityLabel="Custom color"
            >
              <Palette
                size={20}
                color={isCustomColor ? getContrastingTextColor(color) : "white"}
              />
            </Swatch>
          </View>

          {pickerOpen && (
            <ColorPicker
              value={pickerStart}
              onChangeJS={({ hex }) => setColor(hex.slice(0, 7).toUpperCase())}
              style={styles.picker}
            >
              <Panel1 style={styles.panel} />
              <HueSlider />
            </ColorPicker>
          )}

          <TouchableOpacity
            style={[styles.saveButton, !canSave && styles.saveButtonDisabled]}
            activeOpacity={0.5}
            disabled={!canSave}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSave }}
            onPress={save}
          >
            <ThemedText type="subtitle">
              {editing ? "Save" : "Create"}
            </ThemedText>
          </TouchableOpacity>

          {editing && (
            <TouchableOpacity
              style={styles.deleteButton}
              activeOpacity={0.5}
              accessibilityRole="button"
              onPress={confirmDelete}
            >
              <ThemedText style={styles.deleteText}>Delete tag</ThemedText>
            </TouchableOpacity>
          )}
        </BottomSheetView>
      </BottomSheetModal>
    </TagEditSheetContext.Provider>
  );
}

function Swatch({
  color,
  selected,
  onPress,
  accessibilityLabel,
  children,
}: {
  color: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  children?: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `Color ${color}`}
      accessibilityState={{ selected }}
      style={[styles.swatchRing, selected && styles.swatchRingSelected]}
    >
      <View style={[styles.swatch, { backgroundColor: color }]}>
        {children}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    gap: 16,
  },
  title: {
    textAlign: "center",
    color: "#878787",
  },
  preview: {
    alignItems: "center",
    minHeight: 40,
    justifyContent: "center",
  },
  nameInput: {
    backgroundColor: "#2C2C2C",
    color: "white",
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 10,
    fontFamily: "UrbanistRegular",
    fontSize: 20,
  },
  swatches: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
  },
  swatchRing: {
    padding: 3,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "transparent",
  },
  swatchRingSelected: {
    borderColor: "white",
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  picker: {
    gap: 12,
  },
  panel: {
    height: 150,
    borderRadius: 10,
  },
  saveButton: {
    minHeight: 50,
    borderRadius: 10,
    backgroundColor: "#3FA46B",
    alignItems: "center",
    justifyContent: "center",
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  deleteButton: {
    alignSelf: "center",
    padding: 6,
  },
  deleteText: {
    color: "#F87171",
    fontFamily: "UrbanistBold",
    fontSize: 16,
  },
});
