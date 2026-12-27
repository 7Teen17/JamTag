import { ThemedText } from "@/src/components/default/themed-text";
import Divider from "@/src/components/Divider";
import { APP_TAGLINE, FEEDBACK_FORM_URL } from "@/src/constants/app";
import { getManagedPlaylistId, getSongsFromTags } from "@/src/db/db";
import { useSpotifyAuth } from "@/src/hooks/auth/useSpotifyAuth";
import { useTagSummaries } from "@/src/hooks/useTagSummaries";
import type { ServiceProfile } from "@/src/services/music/types";
import { DEFAULT_PROFILE } from "@/src/services/music/types";
import { songCountLabel } from "@/src/utils/format";
import Constants from "expo-constants";
import { useFocusEffect } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Image,
  Linking,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";

export default function ProfileScreen() {
  const { musicService, signOut } = useSpotifyAuth();
  const [profile, setProfile] = useState<ServiceProfile>(DEFAULT_PROFILE);
  const [imageFailed, setImageFailed] = useState(false);
  const [playlistId, setPlaylistId] = useState<string | null>(null);
  // Tag summaries update whenever a tag or a song's tags change, so the song
  // count below stays current too.
  const tagCount = useTagSummaries().length;
  const songCount = getSongsFromTags([]).length;

  // musicService changes on every token refresh. Keep showing the last profile
  // until the new one arrives, so the name and photo don't flash.
  useEffect(() => {
    let active = true;

    async function loadProfile() {
      if (!musicService) return;

      try {
        const result = await musicService.getProfile();
        if (active) {
          setProfile(result);
          setImageFailed(false);
        }
      } catch (error) {
        console.error("Failed to load profile:", error);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, [musicService]);

  // Checked on focus, so it appears after the first export on Create.
  useFocusEffect(
    useCallback(() => {
      let active = true;

      async function loadPlaylistId() {
        try {
          const id = await getManagedPlaylistId();
          if (active) setPlaylistId(id);
        } catch (error) {
          console.warn("Couldn't read the jam playlist ID.", error);
        }
      }

      void loadPlaylistId();
      return () => {
        active = false;
      };
    }, []),
  );

  function confirmLogOut() {
    Alert.alert("Log out of Spotify?", "Your tags stay on this phone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Log Out", style: "destructive", onPress: signOut },
    ]);
  }

  return (
    <>
      <ThemedText type="title" style={styles.title}>
        • Profile
      </ThemedText>
      <Divider />
      <View style={styles.account}>
        <Image
          source={
            imageFailed
              ? DEFAULT_PROFILE.profilePictureSource
              : profile.profilePictureSource
          }
          onError={() => setImageFailed(true)}
          style={styles.profilePicture}
        />
        <View style={styles.accountText}>
          <ThemedText type="subtitle" numberOfLines={1}>
            {profile.username}
          </ThemedText>
          <View style={styles.connection}>
            <View style={styles.connectedDot} />
            <ThemedText style={styles.greyText}>
              Connected to Spotify
            </ThemedText>
          </View>
          <ThemedText style={styles.greyText}>
            {songCountLabel(songCount)} · {tagCount}{" "}
            {tagCount === 1 ? "tag" : "tags"}
          </ThemedText>
        </View>
      </View>
      <Divider />
      {playlistId && (
        <ProfileRow
          label="Open your jam playlist"
          onPress={() =>
            Linking.openURL(`https://open.spotify.com/playlist/${playlistId}`)
          }
        />
      )}
      <ProfileRow
        label="Send feedback"
        onPress={() => Linking.openURL(FEEDBACK_FORM_URL)}
      />
      <Divider />
      <View style={styles.about}>
        <ThemedText style={styles.greyText}>
          JamTag {Constants.expoConfig?.version}
        </ThemedText>
        <ThemedText style={styles.greyText}>{APP_TAGLINE}</ThemedText>
      </View>
      <TouchableOpacity
        style={styles.logOutButton}
        activeOpacity={0.5}
        accessibilityRole="button"
        onPress={confirmLogOut}
      >
        <ThemedText style={styles.logOutText}>Log Out</ThemedText>
      </TouchableOpacity>
    </>
  );
}

function ProfileRow({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={styles.row}
      activeOpacity={0.5}
      accessibilityRole="button"
      onPress={onPress}
    >
      <ThemedText type="bigText">{label}</ThemedText>
      <ChevronRight color="#8D8D8D" size={22} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 40,
    paddingLeft: 10,
  },
  account: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  profilePicture: {
    width: 80,
    height: 80,
    borderRadius: 999,
  },
  accountText: {
    flex: 1,
    gap: 2,
  },
  connection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  connectedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#3FA46B",
  },
  greyText: {
    color: "#8D8D8D",
    fontFamily: "UrbanistRegular",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  about: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 2,
  },
  logOutButton: {
    marginTop: "auto",
    alignSelf: "center",
    padding: 16,
  },
  logOutText: {
    color: "#F87171",
    fontFamily: "UrbanistBold",
    fontSize: 18,
  },
});
