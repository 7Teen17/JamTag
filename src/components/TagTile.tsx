import { Image } from "expo-image";
import { Music } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import type { TagSummary } from "../services/music/types";
import { getContrastingTextColor } from "../utils/color";
import { songCountLabel } from "../utils/format";
import { ThemedText } from "./default/themed-text";

const PADDING = 8;
const GAP = 4;
const EMPTY_CELL = "rgba(0, 0, 0, 0.2)";

type TagTileProps = {
  tag: TagSummary;
  width: number;
  onPress: () => void;
  onLongPress?: () => void;
};

/** A Library grid tile: the tag's color, a cover collage, its name and song count. */
export default function TagTile({
  tag,
  width,
  onPress,
  onLongPress,
}: TagTileProps) {
  const textColor = getContrastingTextColor(tag.color);
  const collageSize = width - PADDING * 2;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`${tag.name}, ${songCountLabel(tag.songCount)}`}
      accessibilityHint="Opens the tag"
      style={({ pressed }) => [
        styles.tile,
        { width, backgroundColor: tag.color, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Collage urls={tag.artworkUrls} size={collageSize} />
      <ThemedText numberOfLines={1} style={[styles.name, { color: textColor }]}>
        {tag.name}
      </ThemedText>
      <ThemedText style={[styles.count, { color: textColor }]}>
        {songCountLabel(tag.songCount)}
      </ThemedText>
    </Pressable>
  );
}

function Collage({ urls, size }: { urls: string[]; size: number }) {
  if (urls.length === 0) {
    return (
      <View
        style={[
          styles.collage,
          styles.emptyCollage,
          { width: size, height: size },
        ]}
      >
        <Music size={size / 3} color="rgba(255, 255, 255, 0.6)" />
      </View>
    );
  }

  if (urls.length === 1) {
    return (
      <Image
        source={{ uri: urls[0] }}
        cachePolicy="memory-disk"
        style={[styles.collage, { width: size, height: size }]}
      />
    );
  }

  // Two or three covers leave the remaining cells empty.
  const cell = (size - GAP) / 2;
  return (
    <View style={[styles.collage, styles.grid, { width: size, height: size }]}>
      {[0, 1, 2, 3].map((index) =>
        urls[index] ? (
          <Image
            key={index}
            source={{ uri: urls[index] }}
            cachePolicy="memory-disk"
            style={{ width: cell, height: cell }}
          />
        ) : (
          <View
            key={index}
            style={{ width: cell, height: cell, backgroundColor: EMPTY_CELL }}
          />
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    padding: PADDING,
    borderRadius: 15,
  },
  collage: {
    borderRadius: 10,
    overflow: "hidden",
  },
  emptyCollage: {
    backgroundColor: EMPTY_CELL,
    alignItems: "center",
    justifyContent: "center",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GAP,
  },
  name: {
    fontFamily: "UrbanistBold",
    fontSize: 18,
    marginTop: 8,
  },
  count: {
    fontFamily: "UrbanistRegular",
    fontSize: 13,
    opacity: 0.8,
  },
});
