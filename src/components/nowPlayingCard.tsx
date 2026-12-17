import { useEffect, useState } from "react";
import {
  AppState,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSpotifyAuth } from "../hooks/auth/useSpotifyAuth";
import { useSongTags } from "../hooks/useSongTags";
import type { PlaybackState } from "../services/music/types";
import { getVisibleTagCount } from "../utils/getVisibleTagCount";
import { useBottomSheet } from "./bottomSheetProvider";
import { ThemedText } from "./default/themed-text";
import Tag from "./tag";

const SONG_END_REFRESH_BUFFER_MS = 3000;
const MAX_PLAYING_REFRESH_MS = 15000;
const FALLBACK_PLAYBACK_REFRESH_MS = 20000;

function getNextPlaybackRefreshDelay(playback: PlaybackState | null) {
  if (!playback?.isPlaying) {
    return FALLBACK_PLAYBACK_REFRESH_MS;
  }

  const { durationMs } = playback.track;
  const { progressMs } = playback;

  if (durationMs === undefined || progressMs === undefined) {
    return FALLBACK_PLAYBACK_REFRESH_MS;
  }

  const remainingMs = durationMs - progressMs;
  const songEndRefreshDelay = Math.max(
    SONG_END_REFRESH_BUFFER_MS,
    remainingMs + SONG_END_REFRESH_BUFFER_MS,
  );

  return Math.min(songEndRefreshDelay, MAX_PLAYING_REFRESH_MS);
}

export default function NowPlayingCard() {
  const { status, musicService } = useSpotifyAuth();
  const [playback, setPlayback] = useState<PlaybackState | null>(null);
  const { openSheet } = useBottomSheet();

  useEffect(() => {
    if (status !== "signedIn") {
      setPlayback(null);
      return;
    }

    const service = musicService;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let isActive = true;
    let latestRequest = 0;

    async function loadPlayback() {
      clearTimeout(timeoutId);
      const request = ++latestRequest;
      let playback: PlaybackState | null = null;

      try {
        playback = await service.getCurrentPlayback();
      } catch (error) {
        console.warn("Failed to load current playback.", error);
      }

      // Ignore stale results when a newer check started meanwhile.
      if (!isActive || request !== latestRequest) {
        return;
      }

      setPlayback(playback);

      timeoutId = setTimeout(
        loadPlayback,
        getNextPlaybackRefreshDelay(playback),
      );
    }

    loadPlayback();

    // Check right away when returning to the app, e.g. after starting a song in Spotify.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") loadPlayback();
    });

    return () => {
      isActive = false;
      clearTimeout(timeoutId);
      subscription.remove();
    };
  }, [status, musicService]);

  const [tagRowWidth, setTagRowWidth] = useState(0);
  const songTags = useSongTags(playback?.track.providerTrackId ?? "");
  const tags = playback ? songTags : [];
  const visibleTagCount = getVisibleTagCount(tags, tagRowWidth, 5);

  return (
    <View style={styles.card}>
      <ThemedText type="smallText" style={styles.nowPlayingText}>
        Now Playing
      </ThemedText>
      <View style={styles.content}>
        <View style={[styles.songInfo, !playback && styles.songInfoEmpty]}>
          <View style={styles.textBlock}>
            <ThemedText type="title" numberOfLines={1} ellipsizeMode="tail">
              {playback ? playback.track.title : "Nothing Playing"}
            </ThemedText>
            {playback ? (
              <View style={styles.artistRow}>
                <ThemedText
                  type="default"
                  style={styles.artistText}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {playback.track.artist}
                </ThemedText>
                {playback.track.isExplicit && (
                  <Tag type="explicit" value="E"></Tag>
                )}
              </View>
            ) : (
              <ThemedText
                type="smallText"
                style={styles.emptyHint}
                numberOfLines={2}
              >
                Currently playing song will show here
              </ThemedText>
            )}
            {tags.length > 0 && (
              <View
                style={styles.tagRow}
                onLayout={(event) =>
                  setTagRowWidth(event.nativeEvent.layout.width)
                }
              >
                {tags.slice(0, visibleTagCount).map((tag) => (
                  <Tag
                    key={tag.id}
                    value={tag.name}
                    color={tag.color}
                    truncate
                  />
                ))}
                {tagRowWidth > 0 && visibleTagCount < tags.length && (
                  <ThemedText
                    type="smallText"
                    numberOfLines={1}
                    style={{ flexShrink: 0 }}
                  >
                    +{tags.length - visibleTagCount}
                  </ThemedText>
                )}
              </View>
            )}
          </View>
          {playback && (
            <TouchableOpacity
              style={styles.tagButton}
              onPress={() => openSheet(playback.track)}
              activeOpacity={0.5}
              accessibilityRole="button"
            >
              <View style={styles.tagButtonContent}>
                <Text style={styles.tagButtonText}>Tag This Song</Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
        <View style={styles.imageContainer}>
          <Image
            source={
              playback?.track.artworkUrl
                ? { uri: playback.track.artworkUrl }
                : require("@/assets/images/no_album_cover.png")
            }
            style={styles.albumImage}
          ></Image>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 15,
    backgroundColor: "#1F1F1F",
    width: "100%",
    height: 150,
    borderColor: "#302F2F",
    borderWidth: 1,
    padding: 10,
  },
  nowPlayingText: {
    position: "absolute",
    paddingLeft: 10,
    paddingTop: 10,
  },
  content: {
    display: "flex",
    flexDirection: "row",
    width: "100%",
    height: "100%",
  },
  songInfo: {
    width: "60%",
    height: "100%",
    alignItems: "flex-end",
    paddingTop: 15,
  },
  // Nothing playing: no button below, so center against the whole card.
  songInfoEmpty: {
    paddingTop: 0,
  },
  artistRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 4,
    maxWidth: "100%",
  },
  artistText: {
    flexShrink: 1,
  },
  tagRow: {
    width: "100%",
    overflow: "hidden",
    justifyContent: "flex-end",
    alignItems: "center",
    display: "flex",
    flexDirection: "row",
    marginTop: 5,
    gap: 5,
  },
  tagButton: {
    height: 36,
    flexShrink: 0,
    backgroundColor: "#3FA46B",
    alignSelf: "stretch",
    borderRadius: 15,
    marginTop: "auto",
  },
  textBlock: {
    flex: 1,
    // Center the text in the space above the button, splitting any spare room.
    justifyContent: "center",
    alignSelf: "stretch",
    alignItems: "flex-end",
  },
  emptyHint: {
    textAlign: "right",
    marginTop: 2,
  },
  tagButtonContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tagButtonText: {
    color: "white",
    fontFamily: "UrbanistBold",
  },
  imageContainer: {
    /// backgroundColor: "#00FF00",
    width: "40%",
    height: "100%",
    alignItems: "flex-end",
  },
  albumImage: {
    height: "100%",
    width: undefined,
    aspectRatio: 1,
    borderRadius: 10,
    overflow: "hidden",
  },
});
