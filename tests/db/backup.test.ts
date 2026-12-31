import { loadApp, makeTrack } from "../helpers";

let db: ReturnType<typeof loadApp>["db"];

beforeEach(() => {
  ({ db } = loadApp());
});

/** A small library: two tags, three songs, one of them with both tags. */
function tagSomeSongs() {
  const chill = db.createTag("chill", "#16A34A");
  const gym = db.createTag("gym", "#DC2626");
  const b = makeTrack("b", { isExplicit: true, durationMs: 1000 });
  db.setTag(makeTrack("a", { album: "Album", isrc: "ISRC-A" }), chill.id, true);
  db.setTag(b, chill.id, true);
  db.setTag(b, gym.id, true);
  db.setTag(makeTrack("c"), gym.id, true);
  return { chill, gym };
}

/** The export without its timestamp, for comparing two libraries. */
function library() {
  const { exportedAt, ...rest } = db.exportLibrary();
  return rest;
}

/** Writes a backup to text and back, as a real backup file would. */
function roundTrip(backup = db.exportLibrary()) {
  return db.parseLibraryBackup(JSON.stringify(backup));
}

describe("exportLibrary", () => {
  it("lists every tag and every tagged song with its tags by name", () => {
    tagSomeSongs();

    const backup = db.exportLibrary();

    expect(backup).toMatchObject({ app: "JamTag", format: db.BACKUP_FORMAT });
    expect(backup.tags.map((tag) => tag.name)).toEqual(["chill", "gym"]);
    expect(
      backup.songs.map((song) => [song.providerTrackId, song.tags]),
    ).toEqual([
      ["a", ["chill"]],
      ["b", ["chill", "gym"]],
      ["c", ["gym"]],
    ]);
    expect(backup.songs[1].isExplicit).toBe(true);
  });

  it("leaves out songs that no longer have tags", () => {
    const { chill } = tagSomeSongs();
    db.setTag(makeTrack("a"), chill.id, false);

    expect(
      db.exportLibrary().songs.map((song) => song.providerTrackId),
    ).toEqual(["b", "c"]);
  });
});

describe("replaceLibrary", () => {
  it("restores a backup into an empty database exactly", () => {
    tagSomeSongs();
    const before = library();
    const backup = roundTrip();

    ({ db } = loadApp());
    db.replaceLibrary(backup);

    expect(library()).toEqual(before);
  });

  it("removes tags and songs that aren't in the backup", () => {
    tagSomeSongs();
    const backup = roundTrip();
    const late = db.createTag("late night");
    db.setTag(makeTrack("d"), late.id, true);

    db.replaceLibrary(backup);

    expect(db.getAllTags().map((tag) => tag.name)).toEqual(["chill", "gym"]);
    expect(
      db
        .getSongsFromTags([])
        .map((song) => song.providerTrackId)
        .sort(),
    ).toEqual(["a", "b", "c"]);
  });

  it("notifies every store", () => {
    const { chill } = tagSomeSongs();
    const backup = roundTrip({ ...db.exportLibrary(), songs: [] });
    const listeners = [jest.fn(), jest.fn(), jest.fn(), jest.fn(), jest.fn()];
    db.subscribeSongTags("", listeners[0]);
    db.subscribeSongTags("a", listeners[1]);
    db.subscribeSongsByTag(chill.id, listeners[2]);
    db.subscribeRecentlyTagged(listeners[3]);
    db.subscribeTagSummaries(listeners[4]);
    db.getTagSummariesSnapshot();

    db.replaceLibrary(backup);

    listeners.forEach((listener) => expect(listener).toHaveBeenCalled());
    expect(db.getSongTagsSnapshot("a")).toEqual([]);
    expect(db.getTagSummariesSnapshot().map((tag) => tag.songCount)).toEqual([
      0, 0,
    ]);
  });
});

describe("parseLibraryBackup", () => {
  it("rejects files that aren't JamTag backups", () => {
    expect(() => db.parseLibraryBackup("not json")).toThrow(
      "This file isn't a JamTag backup.",
    );
    expect(() =>
      db.parseLibraryBackup(JSON.stringify({ app: "Other", format: 1 })),
    ).toThrow("This file isn't a JamTag backup.");
  });

  it("rejects backups from a newer version", () => {
    const newer = { ...db.exportLibrary(), format: db.BACKUP_FORMAT + 1 };

    expect(() => db.parseLibraryBackup(JSON.stringify(newer))).toThrow(
      "newer version of JamTag",
    );
  });

  it("normalizes tag names and skips malformed entries", () => {
    const backup = db.parseLibraryBackup(
      JSON.stringify({
        app: "JamTag",
        format: 1,
        exportedAt: "2026-12-02T10:00:00.000Z",
        tags: [
          { name: "  Chill ", color: "#16A34A", lastUsedAt: 5 },
          { name: "chill", color: "#000000" },
          { name: "bad color", color: "green" },
          { name: "", color: "#000000" },
          "not a tag",
        ],
        songs: [
          {
            provider: "spotify",
            providerTrackId: "a",
            title: "Song a",
            artist: "Artist",
            isExplicit: false,
            tags: ["CHILL", "bad color", "missing"],
          },
          {
            provider: "spotify",
            providerTrackId: "b",
            title: "No tags",
            tags: [],
          },
          {
            provider: "tidal",
            providerTrackId: "c",
            title: "x",
            tags: ["chill"],
          },
          { providerTrackId: "d", tags: ["chill"] },
        ],
      }),
    );

    expect(backup.tags).toEqual([
      { name: "chill", color: "#16A34A", lastUsedAt: 5 },
    ]);
    expect(
      backup.songs.map((song) => [song.providerTrackId, song.tags]),
    ).toEqual([["a", ["chill"]]]);
  });

  it("leaves the current data alone when a file is rejected", () => {
    tagSomeSongs();
    const before = library();

    expect(() => db.replaceLibrary(db.parseLibraryBackup("{"))).toThrow();

    expect(library()).toEqual(before);
  });
});
