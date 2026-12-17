import { loadApp, makeTrack, mockSpotify } from "../helpers";

let app: ReturnType<typeof loadApp>;
let service: InstanceType<typeof app.spotify.SpotifyMusicService>;

beforeEach(() => {
  app = loadApp();
  service = new app.spotify.SpotifyMusicService({ accessToken: "token" });
});

function spotifyItem(id: string, isrc?: string) {
  return {
    id,
    name: `Song ${id}`,
    artists: [{ name: "One" }, { name: "Two" }],
    album: { name: "Album", images: [{ url: `https://img/${id}` }] },
    duration_ms: 1000,
    explicit: false,
    external_ids: isrc ? { isrc } : {},
  };
}

function searchPage(items: object[], offset = 0, hasNext = true) {
  return { body: { tracks: { items, offset, limit: 10, next: hasNext ? "next-url" : null } } };
}

const SEARCH = "GET /search?q=hello&type=track&limit=10&offset=";

describe("searchTracks", () => {
  it("maps Spotify tracks and returns the next offset", async () => {
    mockSpotify({ [`${SEARCH}0`]: searchPage([spotifyItem("a", "I-A")]) });

    const page = await service.searchTracks("hello");

    expect(page.items).toEqual([
      {
        provider: "spotify",
        providerTrackId: "a",
        title: "Song a",
        artist: "One, Two",
        album: "Album",
        artworkUrl: "https://img/a",
        durationMs: 1000,
        isrc: "I-A",
        isExplicit: false,
      },
    ]);
    expect(page.nextOffset).toBe(10);
  });

  it("shows only one release of a recording, preferring the one already tagged", async () => {
    app.db.cacheSong(makeTrack("tagged-release", { isrc: "I-1" }));
    mockSpotify({
      [`${SEARCH}0`]: searchPage([
        spotifyItem("single", "I-1"),
        spotifyItem("album-version", "I-1"),
        spotifyItem("other", "I-2"),
      ]),
    });

    const { items } = await service.searchTracks("hello");

    expect(items.map((track) => track.providerTrackId)).toEqual(["tagged-release", "other"]);
  });

  it("stops paging at Spotify's 1000-result limit", async () => {
    mockSpotify({
      [`${SEARCH}990`]: searchPage([], 990),
      [`${SEARCH}995`]: searchPage([], 995),
      [`${SEARCH}0`]: searchPage([], 0, false),
    });

    expect((await service.searchTracks("hello", 990)).nextOffset).toBe(1000);
    expect((await service.searchTracks("hello", 995)).nextOffset).toBeNull();
    expect((await service.searchTracks("hello", 0)).nextOffset).toBeNull();
  });
});

describe("getTrack", () => {
  it("uses the cached song without calling Spotify", async () => {
    app.db.cacheSong(makeTrack("a"));
    mockSpotify({});

    expect((await service.getTrack("a"))?.title).toBe("Song a");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("fetches an uncached song, then swaps in a cached release with the same ISRC", async () => {
    app.db.cacheSong(makeTrack("tagged-release", { isrc: "I-1" }));
    mockSpotify({
      "GET /tracks/new": { body: spotifyItem("new", "I-1") },
      "GET /tracks/fresh": { body: spotifyItem("fresh", "I-2") },
    });

    expect((await service.getTrack("new"))?.providerTrackId).toBe("tagged-release");
    expect((await service.getTrack("fresh"))?.providerTrackId).toBe("fresh");
  });
});

describe("exportCurrentJam", () => {
  const ME = { "GET /me": { body: { id: "me" } } };
  const MARKER = "[JamTag:current-jam]";
  const playlists = (items: object[], next: string | null = null) => ({ body: { items, next } });
  const playlist = (id: string, owner = "me", description = "") => ({
    id,
    description,
    owner: { id: owner },
  });

  it("rejects an empty jam and non-Spotify tracks", async () => {
    await expect(service.exportCurrentJam([])).rejects.toThrow("Select songs");
    await expect(
      service.exportCurrentJam([makeTrack("a", { provider: "appleMusic" })]),
    ).rejects.toThrow("Only Spotify tracks");
  });

  it("creates a private playlist when none exists, and saves its id", async () => {
    const calls = mockSpotify({
      ...ME,
      "GET /me/playlists?limit=50&offset=0": playlists([playlist("someone-elses", "them", MARKER)]),
      "POST /me/playlists": { body: playlist("created") },
      "PUT /playlists/created/items": { body: {} },
    });

    const result = await service.exportCurrentJam([makeTrack("a"), makeTrack("b")]);

    expect(result.url).toBe("https://open.spotify.com/playlist/created");
    expect(calls.find((call) => call.key === "POST /me/playlists")?.body).toMatchObject({
      public: false,
      description: expect.stringContaining(MARKER),
    });
    expect(calls.at(-1)?.body).toEqual({ uris: ["spotify:track:a", "spotify:track:b"] });
    await expect(app.db.getManagedPlaylistId()).resolves.toBe("created");
  });

  it("reuses the saved playlist, even if it is on a later page", async () => {
    await app.db.saveManagedPlaylistId("saved");
    const calls = mockSpotify({
      ...ME,
      "GET /me/playlists?limit=50&offset=0": playlists([playlist("marked", "me", MARKER)], "next"),
      "GET /me/playlists?limit=50&offset=50": playlists([playlist("saved")]),
      "PUT /playlists/saved/items": { body: {} },
    });

    await service.exportCurrentJam([makeTrack("a")]);

    expect(calls.map((call) => call.key)).not.toContain("POST /me/playlists");
    expect(calls.at(-1)?.key).toBe("PUT /playlists/saved/items");
  });

  it("falls back to the marked playlist when the saved one is gone", async () => {
    await app.db.saveManagedPlaylistId("deleted");
    const calls = mockSpotify({
      ...ME,
      "GET /me/playlists?limit=50&offset=0": playlists([
        playlist("unrelated"),
        playlist("marked", "me", `My mix ${MARKER}`),
      ]),
      "PUT /playlists/marked/items": { body: {} },
    });

    await service.exportCurrentJam([makeTrack("a")]);

    expect(calls.at(-1)?.key).toBe("PUT /playlists/marked/items");
    await expect(app.db.getManagedPlaylistId()).resolves.toBe("marked");
  });

  it("replaces the first 100 tracks, appends the rest in batches, and skips duplicates", async () => {
    const tracks = Array.from({ length: 250 }, (_, i) => makeTrack(`t${i}`));
    const calls = mockSpotify({
      ...ME,
      "GET /me/playlists?limit=50&offset=0": playlists([playlist("jam", "me", MARKER)]),
      "PUT /playlists/jam/items": { body: {} },
      "POST /playlists/jam/items": { body: {} },
    });

    await service.exportCurrentJam([...tracks, tracks[0]]);

    const uploads = calls.filter((call) => call.key.endsWith("/playlists/jam/items"));
    expect(uploads.map((call) => [call.key.split(" ")[0], call.body.uris.length])).toEqual([
      ["PUT", 100],
      ["POST", 100],
      ["POST", 50],
    ]);
  });
});
