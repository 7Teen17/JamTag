import { loadApp, makeTrack } from "../helpers";

let db: ReturnType<typeof loadApp>["db"];

beforeEach(() => {
  ({ db } = loadApp());
});

afterEach(() => {
  jest.restoreAllMocks();
});

const ids = (songs: { providerTrackId: string }[]) =>
  songs.map((song) => song.providerTrackId).sort();

describe("createTag", () => {
  it("trims and lowercases the name", () => {
    const tag = db.createTag("  Late Night  ", "#123abc");

    expect(tag).toEqual({
      id: expect.any(Number),
      name: "late night",
      color: "#123abc",
    });
    expect(db.getAllTags()).toEqual([tag]);
  });

  it("returns the existing tag for a name that differs only in case or spacing", () => {
    const first = db.createTag("chill");
    const second = db.createTag(" CHILL ", "#000000");

    expect(second).toEqual(first);
    expect(db.getAllTags()).toHaveLength(1);
  });

  it("picks a color from the palette when none is given", () => {
    expect(db.tagColors).toContain(db.createTag("chill").color);
  });

  it("rejects an empty name", () => {
    expect(() => db.createTag("   ")).toThrow("Tag name cannot be empty.");
  });

  it("rejects a color that isn't six-digit hex", () => {
    expect(() => db.createTag("chill", "red")).toThrow("six-digit hex");
    expect(() => db.createTag("chill", "#fff")).toThrow("six-digit hex");
    expect(db.getAllTags()).toEqual([]);
  });
});

describe("updateTag", () => {
  it("renames and recolors, normalizing the name", () => {
    const tag = db.createTag("chill", "#111111");

    db.updateTag({ id: tag.id, name: " Mellow ", color: "#222222" });

    expect(db.getAllTags()).toEqual([
      { id: tag.id, name: "mellow", color: "#222222" },
    ]);
  });

  it("allows keeping the same name", () => {
    const tag = db.createTag("chill", "#111111");

    expect(() => db.updateTag({ ...tag, color: "#222222" })).not.toThrow();
  });

  it("rejects a name another tag already uses", () => {
    db.createTag("chill");
    const other = db.createTag("gym");

    expect(() => db.updateTag({ ...other, name: "Chill" })).toThrow(
      "already exists",
    );
  });

  it("rejects an empty name, a bad color and a missing tag", () => {
    const tag = db.createTag("chill", "#111111");

    expect(() => db.updateTag({ ...tag, name: " " })).toThrow(
      "cannot be empty",
    );
    expect(() => db.updateTag({ ...tag, color: "blue" })).toThrow(
      "six-digit hex",
    );
    expect(() =>
      db.updateTag({ id: 999, name: "x", color: "#111111" }),
    ).toThrow("Tag no longer exists.");
  });
});

describe("setTag", () => {
  it("caches the song and links it to the tag", () => {
    const tag = db.createTag("chill");
    const song = makeTrack("a", { isExplicit: true, isrc: "ISRC-A" });

    db.setTag(song, tag.id, true);

    expect(db.getTagsFromSong(song)).toEqual([tag]);
    expect(db.getCachedSong("a")).toMatchObject({
      title: "Song a",
      isExplicit: true,
      isrc: "ISRC-A",
    });
  });

  it("removes the link but keeps the cached song", () => {
    const tag = db.createTag("chill");
    const song = makeTrack("a");
    db.setTag(song, tag.id, true);

    db.setTag(song, tag.id, false);

    expect(db.getTagsFromSong(song)).toEqual([]);
    expect(db.getCachedSong("a")).not.toBeNull();
  });

  it("does nothing for a tag that doesn't exist", () => {
    db.setTag(makeTrack("a"), 999, true);

    expect(db.getCachedSong("a")).toBeNull();
  });
});

describe("getSongsFromTags", () => {
  // a: x y   b: x   c: y z   d: z   e: cached but untagged
  let x: number, y: number, z: number;

  beforeEach(() => {
    [x, y, z] = ["x", "y", "z"].map((name) => db.createTag(name).id);
    const tagSong = (id: string, tags: number[]) =>
      tags.forEach((tag) => db.setTag(makeTrack(id), tag, true));
    tagSong("a", [x, y]);
    tagSong("b", [x]);
    tagSong("c", [y, z]);
    tagSong("d", [z]);
    db.cacheSong(makeTrack("e"));
  });

  it.each([
    ["no filters: every tagged song", [], [], [], ["a", "b", "c", "d"]],
    ["required x", [() => x], [], [], ["a", "b"]],
    ["required x and y: songs with both", [() => x, () => y], [], [], ["a"]],
    [
      "duplicate required ids count once",
      [() => x, () => x],
      [],
      [],
      ["a", "b"],
    ],
    ["include y", [], [], [() => y], ["a", "c"]],
    ["include x or z", [], [], [() => x, () => z], ["a", "b", "c", "d"]],
    ["exclude z", [], [() => z], [], ["a", "b"]],
    ["required y, exclude z", [() => y], [() => z], [], ["a"]],
    [
      "include x or z, exclude y",
      [],
      [() => y],
      [() => x, () => z],
      ["b", "d"],
    ],
    ["required x, include y or z", [() => x], [], [() => y, () => z], ["a"]],
  ])("%s", (_, required, excluded, anyOf, expected) => {
    const get = (fns: (() => number)[]) => fns.map((fn) => fn());

    expect(
      ids(db.getSongsFromTags(get(required), get(excluded), get(anyOf))),
    ).toEqual(expected);
  });

  it("returns isExplicit as a boolean", () => {
    db.setTag(makeTrack("f", { isExplicit: true }), x, true);

    const songs = db.getSongsFromTags([x]);

    expect(songs.find((song) => song.providerTrackId === "f")?.isExplicit).toBe(
      true,
    );
    expect(songs.find((song) => song.providerTrackId === "b")?.isExplicit).toBe(
      false,
    );
  });
});

describe("deleteTag", () => {
  it("removes the tag from every song but keeps the songs", () => {
    const chill = db.createTag("chill");
    const gym = db.createTag("gym");
    db.setTag(makeTrack("a"), chill.id, true);
    db.setTag(makeTrack("a"), gym.id, true);

    db.deleteTag(chill.id);

    expect(db.getAllTags()).toEqual([gym]);
    expect(db.getTagsFromSong({ providerTrackId: "a" })).toEqual([gym]);
    expect(db.getCachedSong("a")).not.toBeNull();
  });
});

describe("getCachedSong", () => {
  it("falls back to a cached song with the same ISRC", () => {
    db.cacheSong(makeTrack("original", { isrc: "ISRC-1" }));

    expect(db.getCachedSong("other-release", "ISRC-1")?.providerTrackId).toBe(
      "original",
    );
    expect(db.getCachedSong("other-release")).toBeNull();
    expect(db.getCachedSong("other-release", "ISRC-2")).toBeNull();
  });
});

describe("recently tagged", () => {
  it("lists the most recently tagged songs first", () => {
    const tag = db.createTag("chill");
    const now = jest.spyOn(Date, "now");

    now.mockReturnValue(1000);
    db.setTag(makeTrack("a"), tag.id, true);
    now.mockReturnValue(2000);
    db.setTag(makeTrack("b"), tag.id, true);
    expect(db.getRecentlyTaggedSnapshot()).toEqual(["b", "a"]);

    const other = db.createTag("gym");
    now.mockReturnValue(3000);
    db.setTag(makeTrack("a"), other.id, true);
    expect(db.getRecentlyTaggedSnapshot()).toEqual(["a", "b"]);
  });

  it("leaves out songs with no tags left, and respects the limit", () => {
    const tag = db.createTag("chill");
    ["a", "b", "c"].forEach((id) => db.setTag(makeTrack(id), tag.id, true));
    db.setTag(makeTrack("b"), tag.id, false);

    expect(db.getRecentlyTaggedSnapshot().sort()).toEqual(["a", "c"]);
    expect(db.getRecentlyTaggedSnapshot(1)).toHaveLength(1);
  });
});

describe("tag summaries", () => {
  const summary = (name: string) =>
    db.getTagSummariesSnapshot().find((tag) => tag.name === name)!;

  it("counts songs per tag, including tags with none, sorted by name", () => {
    const chill = db.createTag("chill");
    db.createTag("empty");
    const gym = db.createTag("gym");
    db.setTag(makeTrack("a"), chill.id, true);
    db.setTag(makeTrack("b"), chill.id, true);
    db.setTag(makeTrack("a"), gym.id, true);

    expect(
      db
        .getTagSummariesSnapshot()
        .map(({ name, songCount }) => [name, songCount]),
    ).toEqual([
      ["chill", 2],
      ["empty", 0],
      ["gym", 1],
    ]);
  });

  it("collects up to four distinct covers, most recently tagged first", () => {
    const tag = db.createTag("chill");
    const now = jest.spyOn(Date, "now");
    ["a", "b", "c", "d", "e", "f"].forEach((id, i) => {
      now.mockReturnValue(1000 + i);
      // b shares a's cover, and f has none.
      const artworkUrl =
        id === "b" ? "cover-a" : id === "f" ? undefined : `cover-${id}`;
      db.setTag(makeTrack(id, { artworkUrl }), tag.id, true);
    });

    expect(summary("chill").artworkUrls).toEqual([
      "cover-e",
      "cover-d",
      "cover-c",
      "cover-a",
    ]);
  });

  it("records when a tag was created and last added to or removed from a song", () => {
    const now = jest.spyOn(Date, "now");
    now.mockReturnValue(1000);
    const tag = db.createTag("chill");
    expect(summary("chill").lastUsedAt).toBe(1000);

    now.mockReturnValue(2000);
    db.setTag(makeTrack("a"), tag.id, true);
    expect(summary("chill").lastUsedAt).toBe(2000);

    now.mockReturnValue(3000);
    db.setTag(makeTrack("a"), tag.id, true); // no change
    expect(summary("chill").lastUsedAt).toBe(2000);

    db.setTag(makeTrack("a"), tag.id, false);
    expect(summary("chill").lastUsedAt).toBe(3000);
  });

  it("refreshes and notifies on create, tag, rename and delete", () => {
    const listener = jest.fn();
    db.subscribeTagSummaries(listener);

    const tag = db.createTag("chill");
    db.setTag(makeTrack("a"), tag.id, true);
    expect(summary("chill").songCount).toBe(1);

    db.updateTag({ ...tag, name: "mellow" });
    expect(summary("mellow")).toBeDefined();

    db.deleteTag(tag.id);
    expect(db.getTagSummariesSnapshot()).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(4);
  });

  it("returns the same snapshot until something changes", () => {
    db.createTag("chill");
    const before = db.getTagSummariesSnapshot();

    expect(db.getTagSummariesSnapshot()).toBe(before);
    db.createTag("gym");
    expect(db.getTagSummariesSnapshot()).not.toBe(before);
  });
});

describe("change notifications", () => {
  it("notifies song, recently tagged and songs-by-tag listeners when a tag is added", () => {
    const tag = db.createTag("chill");
    const songListener = jest.fn();
    const otherSongListener = jest.fn();
    const recentListener = jest.fn();
    const byTagListener = jest.fn();
    db.subscribeSongTags("a", songListener);
    db.subscribeSongTags("b", otherSongListener);
    db.subscribeRecentlyTagged(recentListener);
    db.subscribeSongsByTag(tag.id, byTagListener);

    db.setTag(makeTrack("a"), tag.id, true);

    expect(songListener).toHaveBeenCalledTimes(1);
    expect(otherSongListener).not.toHaveBeenCalled();
    expect(recentListener).toHaveBeenCalledTimes(1);
    expect(byTagListener).toHaveBeenCalledTimes(1);
    expect(db.getSongTagsSnapshot("a")).toEqual([tag]);
    expect(ids(db.getSongsByTagsSnapshot(tag.id))).toEqual(["a"]);
  });

  it("doesn't notify when setTag changes nothing", () => {
    const tag = db.createTag("chill");
    db.setTag(makeTrack("a"), tag.id, true);
    const listener = jest.fn();
    db.subscribeSongTags("a", listener);

    db.setTag(makeTrack("a"), tag.id, true);
    db.setTag(makeTrack("b"), tag.id, false);

    expect(listener).not.toHaveBeenCalled();
  });

  it("stops notifying after unsubscribing", () => {
    const tag = db.createTag("chill");
    const listener = jest.fn();
    const unsubscribe = db.subscribeSongTags("a", listener);

    unsubscribe();
    db.setTag(makeTrack("a"), tag.id, true);

    expect(listener).not.toHaveBeenCalled();
  });

  it("returns the same snapshot until something changes", () => {
    const tag = db.createTag("chill");
    const before = db.getSongTagsSnapshot("a");

    expect(db.getSongTagsSnapshot("a")).toBe(before);
    db.setTag(makeTrack("a"), tag.id, true);
    expect(db.getSongTagsSnapshot("a")).not.toBe(before);
  });

  it("refreshes the all-tags list on create, update and delete", () => {
    const listener = jest.fn();
    db.subscribeSongTags("", listener);

    const tag = db.createTag("chill");
    expect(db.getSongTagsSnapshot("")).toEqual([tag]);

    db.updateTag({ ...tag, name: "mellow" });
    expect(db.getSongTagsSnapshot("")[0].name).toBe("mellow");

    db.deleteTag(tag.id);
    expect(db.getSongTagsSnapshot("")).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("notifies songs that carry a tag when it is renamed or deleted", () => {
    const tag = db.createTag("chill");
    db.setTag(makeTrack("a"), tag.id, true);
    const songListener = jest.fn();
    const recentListener = jest.fn();
    db.subscribeSongTags("a", songListener);
    db.subscribeRecentlyTagged(recentListener);

    db.updateTag({ ...tag, name: "mellow" });
    expect(db.getSongTagsSnapshot("a")[0].name).toBe("mellow");

    db.deleteTag(tag.id);
    expect(db.getSongTagsSnapshot("a")).toEqual([]);
    expect(songListener).toHaveBeenCalledTimes(2);
    expect(recentListener).toHaveBeenCalledTimes(1);
  });
});
