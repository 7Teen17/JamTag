import {
  SpotifyApiError,
  spotifyRequest,
} from "@/src/services/music/providers/spotify-api";
import { mockSpotify } from "../helpers";

async function requestError(path: string) {
  try {
    await spotifyRequest("token", path);
  } catch (error) {
    return error as SpotifyApiError;
  }
  throw new Error("Expected spotifyRequest to throw.");
}

describe("spotifyRequest", () => {
  it("sends the bearer token and adds a JSON content type when there is a body", async () => {
    mockSpotify({ "POST /me/playlists": { body: {} } });

    await spotifyRequest("token", "/me/playlists", {
      method: "POST",
      body: JSON.stringify({ name: "x" }),
    });

    const headers = (globalThis.fetch as jest.Mock).mock.calls[0][1].headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer token");
    expect(headers.get("Content-Type")).toBe("application/json");
  });

  it("returns null for 204 No Content", async () => {
    mockSpotify({ "GET /me/player/currently-playing": { status: 204 } });

    await expect(spotifyRequest("token", "/me/player/currently-playing")).resolves.toBeNull();
  });

  it("refuses to send a request without a token", async () => {
    mockSpotify({});

    await expect(spotifyRequest("", "/me")).rejects.toThrow("access token is missing");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("turns an expired token into a SpotifyApiError", async () => {
    mockSpotify({ "GET /me": { status: 401 } });

    const error = await requestError("/me");

    expect(error).toBeInstanceOf(SpotifyApiError);
    expect(error.status).toBe(401);
    expect(error.message).toContain("invalid or expired");
  });

  it("reports the quota reason and retry time on 429", async () => {
    mockSpotify({
      "GET /me": {
        status: 429,
        body: { error: { reason: "QUOTA_EXCEEDED", message: "Slow down." } },
        headers: { "Retry-After": "30" },
      },
    });

    const error = await requestError("/me");

    expect(error.reason).toBe("QUOTA_EXCEEDED");
    expect(error.retryAfterSeconds).toBe(30);
    expect(error.message).toContain("quota exceeded");
    expect(error.message).toContain("Retry after 30 seconds.");
    expect(error.message).toContain("Slow down. (429)");
  });

  it("ignores a Retry-After header that isn't a number", async () => {
    mockSpotify({ "GET /me": { status: 429, headers: { "Retry-After": "soon" } } });

    const error = await requestError("/me");

    expect(error.retryAfterSeconds).toBeUndefined();
    expect(error.message).toContain("rate limit exceeded");
  });

  it("treats 5xx responses as Spotify being unavailable", async () => {
    mockSpotify({ "GET /me": { status: 503 } });

    expect((await requestError("/me")).message).toContain("temporarily unavailable");
  });
});
