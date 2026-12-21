import { loadApp, makeTrack } from "../helpers";

// The schema exactly as phones created it before migrations existed (version 0).
const PRE_MIGRATION_SCHEMA = `
  CREATE TABLE songs (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    title TEXT NOT NULL,
    artist TEXT,
    album TEXT,
    artwork_url TEXT,
    durationMs INTEGER,
    isrc TEXT,
    is_explicit INTEGER NOT NULL DEFAULT 0,
    last_tagged_at INTEGER
  );
  CREATE TABLE tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL DEFAULT '#079f38'
  );
  CREATE TABLE song_tags (
    song_id TEXT NOT NULL,
    tag_id INTEGER NOT NULL,
    PRIMARY KEY (song_id, tag_id),
    FOREIGN KEY (song_id) REFERENCES songs(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
  );
`;

// Two tagged songs and one unused tag, as an existing user might have.
const EXISTING_DATA = `
  INSERT INTO songs (id, provider, title, artist, last_tagged_at) VALUES
    ('a', 'spotify', 'Song a', 'Artist', 1000),
    ('b', 'spotify', 'Song b', 'Artist', 2000);
  INSERT INTO tags (id, name, color) VALUES
    (1, 'chill', '#2563EB'), (2, 'gym', '#DC2626'), (3, 'unused', '#16A34A');
  INSERT INTO song_tags (song_id, tag_id) VALUES ('a', 1), ('b', 1), ('a', 2);
`;

function version(rawDb: ReturnType<typeof loadApp>["rawDb"]) {
  return rawDb.getFirstSync<{ user_version: number }>("PRAGMA user_version")!
    .user_version;
}

function columns(rawDb: ReturnType<typeof loadApp>["rawDb"], table: string) {
  return rawDb
    .getAllSync<{ name: string }>(`PRAGMA table_info(${table})`)
    .map((column) => column.name);
}

describe("setupDB migrations", () => {
  it("builds the full schema on a fresh install", () => {
    const { db, rawDb } = loadApp();

    expect(version(rawDb)).toBe(db.DB_VERSION);
    expect(columns(rawDb, "tags")).toEqual([
      "id",
      "name",
      "color",
      "last_used_at",
    ]);
    expect(columns(rawDb, "song_tags")).toEqual(["song_id", "tag_id"]);
  });

  it("upgrades a pre-migration database without losing tags or songs", () => {
    const { db, rawDb } = loadApp({ setup: false });
    rawDb.execSync(PRE_MIGRATION_SCHEMA + EXISTING_DATA);

    db.setupDB();

    expect(version(rawDb)).toBe(db.DB_VERSION);
    expect(
      db.getTagSummariesSnapshot().map(({ name, songCount, lastUsedAt }) => ({
        name,
        songCount,
        lastUsedAt,
      })),
    ).toEqual([
      // Filled in from each tag's most recently tagged song.
      { name: "chill", songCount: 2, lastUsedAt: 2000 },
      { name: "gym", songCount: 1, lastUsedAt: 1000 },
      { name: "unused", songCount: 0, lastUsedAt: null },
    ]);
    expect(db.getCachedSong("b")?.title).toBe("Song b");
  });

  it("leaves an upgraded database fully working", () => {
    const { db, rawDb } = loadApp({ setup: false });
    rawDb.execSync(PRE_MIGRATION_SCHEMA + EXISTING_DATA);
    db.setupDB();
    jest.spyOn(Date, "now").mockReturnValue(5000);

    db.setTag(makeTrack("c"), 3, true);
    const created = db.createTag("new");

    expect(
      db.getSongsFromTags([3]).map((song) => song.providerTrackId),
    ).toEqual(["c"]);
    expect(
      db.getTagSummariesSnapshot().find((tag) => tag.id === 3)?.lastUsedAt,
    ).toBe(5000);
    expect(created.id).toBe(4);
    jest.restoreAllMocks();
  });

  it("handles a version-0 database that already has last_used_at", () => {
    // A phone that ran this change before migrations were added.
    const { db, rawDb } = loadApp({ setup: false });
    rawDb.execSync(
      PRE_MIGRATION_SCHEMA +
        EXISTING_DATA +
        "ALTER TABLE tags ADD COLUMN last_used_at INTEGER;" +
        "UPDATE tags SET last_used_at = 9000 WHERE id = 2;",
    );

    db.setupDB();

    const lastUsed = (id: number) =>
      db.getTagSummariesSnapshot().find((tag) => tag.id === id)?.lastUsedAt;
    expect(version(rawDb)).toBe(db.DB_VERSION);
    expect(lastUsed(2)).toBe(9000); // kept
    expect(lastUsed(1)).toBe(2000); // filled in
  });

  it("does nothing when run again", () => {
    const { db, rawDb } = loadApp({ setup: false });
    rawDb.execSync(PRE_MIGRATION_SCHEMA + EXISTING_DATA);
    db.setupDB();
    const before = db.getTagSummaries();

    db.setupDB();

    expect(version(rawDb)).toBe(db.DB_VERSION);
    expect(db.getTagSummaries()).toEqual(before);
  });
});
