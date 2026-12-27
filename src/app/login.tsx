import { Image } from "expo-image";
import { Alert, StyleSheet, TouchableHighlight, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { APP_TAGLINE } from "../constants/app";
import { ThemedText } from "../components/default/themed-text";
import Tag from "../components/tag";
import { useSpotifyAuth } from "../hooks/auth/useSpotifyAuth";

// Decorative examples of the kind of tags users make.
const SAMPLE_TAGS = [
  { name: "late night", color: "#9333EA" },
  { name: "driving", color: "#2563EB" },
  { name: "workout", color: "#DC2626" },
  { name: "mellow", color: "#16A34A" },
  { name: "acoustic", color: "#EA580C" },
  { name: "summer", color: "#0891B2" },
];

export default function LoginScreen() {
  const { isSigningIn, signIn, canSignIn } = useSpotifyAuth();
  const { bottom } = useSafeAreaInsets();

  const handleSpotifyPress = async () => {
    if (!canSignIn) {
      return;
    }
    try {
      await signIn();
    } catch (error) {
      Alert.alert(
        "Spotify Login Failed",
        error instanceof Error
          ? error.message
          : "Unable to sign in with Spotify.",
      );
    }
  };

  return (
    <View style={[styles.container, { paddingBottom: bottom + 16 }]}>
      <View style={styles.hero}>
        <ThemedText type="title" style={styles.title}>
          JamTag
        </ThemedText>
        <ThemedText style={styles.tagline}>{APP_TAGLINE}</ThemedText>
        <View
          style={styles.sampleTags}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {SAMPLE_TAGS.map((tag) => (
            <Tag
              key={tag.name}
              value={tag.name}
              color={tag.color}
              type="large"
            />
          ))}
        </View>
      </View>

      <ThemedText type="smallText" style={styles.note}>
        JamTag sees what&apos;s playing and makes one private playlist.
      </ThemedText>
      <TouchableHighlight
        disabled={!canSignIn}
        accessibilityRole="button"
        accessibilityLabel="Log in with Spotify"
        accessibilityState={{ disabled: !canSignIn, busy: isSigningIn }}
        onPress={handleSpotifyPress}
        underlayColor="#17a347"
        style={[styles.spotifyButton, !canSignIn && styles.disabledButton]}
      >
        <View style={styles.buttonContent}>
          <ThemedText type="subtitle">Log in with</ThemedText>
          <Image
            source={require("@/assets/images/Spotify_White_WText.svg")}
            style={styles.spotifyLogo}
            contentFit="contain"
          />
        </View>
      </TouchableHighlight>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
  },
  hero: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 50,
    lineHeight: 60,
  },
  tagline: {
    fontFamily: "UrbanistRegular",
    fontSize: 18,
    color: "#B2B2B2",
    textAlign: "center",
    marginTop: 4,
  },
  sampleTags: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    maxWidth: 320,
    marginTop: 32,
  },
  note: {
    textAlign: "center",
    marginBottom: 12,
    paddingHorizontal: 10,
  },
  spotifyButton: {
    backgroundColor: "#1bbc53",
    borderRadius: 12,
    minHeight: 56,
    justifyContent: "center",
  },
  disabledButton: {
    opacity: 0.6,
  },
  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  spotifyLogo: {
    width: 90,
    height: 25,
  },
});
