import * as SecureStore from "expo-secure-store";
import * as SQLite from "expo-sqlite";
import type { MusicTrack, SongTag, TagSummary } from "../services/music/types";

const db = SQLite.openDatabaseSync("music.db");

// Swatches in the tag edit sheet, in rainbow order. New tags without a chosen
// color also get a random one from here.
export const tagColors = [
  "#DC2626",
  "#EA580C",
  "#CA8A04",
  "#16A34A",
  "#0D9488",
  "#0891B2",
  "#2563EB",
  "#4F46E5",
  "#9333EA",
  "#DB2777",
];

export function randomTagColor() {
  return tagColors[Math.floor(Math.random() * tagColors.length)];
}

const TAG_ARTWORK_LIMIT = 4;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const songTagSnapshots = new Map<string, SongTag[]>();
const songTagListeners = new Map<string, Set<() => void>>();
const recentlyTaggedSnapshots = new Map<number, string[]>();
const recentlyTaggedListeners = new Set<() => void>();
const songsByTagSnapshots = new Map<number, MusicTrack[]>();
const songsByTagListeners = new Map<number, Set<() => void>>();
let tagSummariesSnapshot: TagSummary[] | null = null;
const tagSummariesListeners = new Set<() => void>();

const MANAGED_PLAYLIST_KEY = "MANAGED_PLAYLIST";

export function subscribeTagSummaries(listener: () => void) {
  tagSummariesListeners.add(listener);
  return () => {
    tagSummariesListeners.delete(listener);
  };
}

export function getTagSummariesSnapshot() {
  tagSummariesSnapshot ??= getTagSummaries();
  return tagSummariesSnapshot;
}

function notifyTagSummariesChanged() {
  tagSummariesSnapshot = null;
  tagSummariesListeners.forEach((listener) => listener());
}

/**
 * Every tag with its song count, when it was last used, and up to four
 * distinct album covers from its most recently tagged songs. Sorted by name.
 */
export function getTagSummaries(): TagSummary[] {
  const tags = db.getAllSync<
    SongTag & { songCount: number; lastUsedAt: number | null }
  >(
    `SELECT t.id, t.name, t.color, t.last_used_at AS lastUsedAt,
       COUNT(st.song_id) AS songCount
     FROM tags AS t
     LEFT JOIN song_tags AS st ON st.tag_id = t.id
     GROUP BY t.id
     ORDER BY t.name`,
  );
  const covers = db.getAllSync<{ tagId: number; url: string }>(
    `SELECT st.tag_id AS tagId, s.artwork_url AS url
     FROM song_tags AS st
     JOIN songs AS s ON s.id = st.song_id
     WHERE s.artwork_url IS NOT NULL
     ORDER BY s.last_tagged_at DESC, s.id ASC`,
  );

  const artworkByTag = new Map<number, string[]>();
  for (const { tagId, url } of covers) {
    const urls = artworkByTag.get(tagId) ?? [];
    // Songs from the same album share a cover, so skip repeats.
    if (urls.length < TAG_ARTWORK_LIMIT && !urls.includes(url)) urls.push(url);
    artworkByTag.set(tagId, urls);
  }

  return tags.map((tag) => ({
    ...tag,
    artworkUrls: artworkByTag.get(tag.id) ?? [],
  }));
}

export function subscribeRecentlyTagged(listener: () => void) {
  recentlyTaggedListeners.add(listener);
  return () => {
    recentlyTaggedListeners.delete(listener);
  };
}

export function getRecentlyTaggedSongIds(limit = 10) {
  return db
    .getAllSync<{ id: string }>(
      `SELECT s.id FROM songs AS s
     WHERE s.last_tagged_at IS NOT NULL
       AND EXISTS (SELECT 1 FROM song_tags AS st WHERE st.song_id = s.id)
     ORDER BY s.last_tagged_at DESC, s.id ASC
     LIMIT ?`,
      [limit],
    )
    .map((song) => song.id);
}

export function getSongsByTagsSnapshot(tagID: number) {
  let songs = songsByTagSnapshots.get(tagID);
  if (!songs) {
    songs = getSongsFromTags([tagID]);
    songsByTagSnapshots.set(tagID, songs);
  }
  return songs;
}

function notifySongsByTagChanged(tagID: number) {
  songsByTagSnapshots.delete(tagID);
  songsByTagListeners.get(tagID)?.forEach((listener) => listener());
}

export function getRecentlyTaggedSnapshot(limit = 10) {
  let songIds = recentlyTaggedSnapshots.get(limit);
  if (!songIds) {
    songIds = getRecentlyTaggedSongIds(limit);
    recentlyTaggedSnapshots.set(limit, songIds);
  }
  return songIds;
}

function notifyRecentlyTaggedChanged() {
  recentlyTaggedSnapshots.clear();
  recentlyTaggedListeners.forEach((listener) => listener());
}

export function subscribeSongsByTag(tagID: number, listener: () => void) {
  let listeners = songsByTagListeners.get(tagID);
  if (!listeners) {
    listeners = new Set();
    songsByTagListeners.set(tagID, listeners);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) songsByTagListeners.delete(tagID);
  };
}

export function subscribeSongTags(songId: string, listener: () => void) {
  let listeners = songTagListeners.get(songId);
  if (!listeners) {
    listeners = new Set();
    songTagListeners.set(songId, listeners);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) songTagListeners.delete(songId);
  };
}

export function getSongTagsSnapshot(songId: string): SongTag[] {
  let tags = songTagSnapshots.get(songId);
  if (!tags) {
    tags = songId ? getTagsFromSong({ providerTrackId: songId }) : getAllTags();
    songTagSnapshots.set(songId, tags);
  }
  return tags;
}

function notifySongTagsChanged(songId: string) {
  songTagSnapshots.delete(songId);
  songTagListeners.get(songId)?.forEach((listener) => listener());
}

/** For changes that touch everything at once, such as restoring a backup. */
function notifyAllChanged() {
  songTagSnapshots.clear();
  songsByTagSnapshots.clear();
  recentlyTaggedSnapshots.clear();
  tagSummariesSnapshot = null;
  songTagListeners.forEach((listeners) =>
    listeners.forEach((listener) => listener()),
  );
  songsByTagListeners.forEach((listeners) =>
    listeners.forEach((listener) => listener()),
  );
  recentlyTaggedListeners.forEach((listener) => listener());
  tagSummariesListeners.forEach((listener) => listener());
}

function hasColumn(table: string, column: string) {
  return db
    .getAllSync<{ name: string }>(`PRAGMA table_info(${table})`)
    .some((info) => info.name === column);
}

/**
 * Each entry upgrades the database by one version, in order; the database's
 * version is stored in `PRAGMA user_version`. Once a migration has shipped to
 * anyone's phone, never edit it: add a new entry to the end instead.
 */
const MIGRATIONS: (() => void)[] = [
  // 1: The original schema. IF NOT EXISTS makes this a no-op on phones that
  // created these tables before migrations existed (also version 0).
  () =>
    db.execSync(`
      CREATE TABLE IF NOT EXISTS songs (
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

      CREATE TABLE IF NOT EXISTS tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        color TEXT NOT NULL DEFAULT '#079f38'
      );

      CREATE TABLE IF NOT EXISTS song_tags (
        song_id TEXT NOT NULL,
        tag_id INTEGER NOT NULL,
        PRIMARY KEY (song_id, tag_id),
        FOREIGN KEY (song_id) REFERENCES songs(id) ON DELETE CASCADE,
        FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
      );
    `),

  // 2: When each tag was last used, filled in from its most recently tagged
  // song. Phones that ran pre-migration builds of this change may already
  // have the column.
  () => {
    if (!hasColumn("tags", "last_used_at")) {
      db.execSync("ALTER TABLE tags ADD COLUMN last_used_at INTEGER");
    }
    db.execSync(`
      UPDATE tags SET last_used_at = (
        SELECT MAX(s.last_tagged_at)
        FROM song_tags AS st
        JOIN songs AS s ON s.id = st.song_id
        WHERE st.tag_id = tags.id
      )
      WHERE last_used_at IS NULL
    `);
  },
];

export const DB_VERSION = MIGRATIONS.length;

/** Brings the database up to the latest version. Safe to run on every launch. */
export function setupDB() {
  // Has no effect inside a transaction, so it runs first.
  db.execSync("PRAGMA foreign_keys = ON");
  const version =
    db.getFirstSync<{ user_version: number }>("PRAGMA user_version")
      ?.user_version ?? 0;

  for (let next = version; next < MIGRATIONS.length; next++) {
    // One transaction per step: if a migration fails, the database stays at
    // the last good version instead of half-upgraded.
    db.withTransactionSync(() => {
      MIGRATIONS[next]();
      db.execSync(`PRAGMA user_version = ${next + 1}`);
    });
  }
}

export async function getManagedPlaylistId() {
  return SecureStore.getItemAsync(MANAGED_PLAYLIST_KEY);
}

export async function saveManagedPlaylistId(playlistId: string) {
  await SecureStore.setItemAsync(MANAGED_PLAYLIST_KEY, playlistId);
}

export function cacheSong(song: MusicTrack) {
  db.runSync(
    `
      INSERT INTO songs (id, provider, title, artist, album, artwork_url, durationMs, isrc, is_explicit)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        provider = excluded.provider,
        title = excluded.title,
        artist = excluded.artist,
        album = excluded.album,
        artwork_url = excluded.artwork_url,
        durationMs = excluded.durationMs,
        isrc = excluded.isrc,
        is_explicit = excluded.is_explicit
    `,
    [
      song.providerTrackId,
      song.provider,
      song.title,
      song.artist,
      song.album ?? null,
      song.artworkUrl ?? null,
      song.durationMs ?? null,
      song.isrc ?? null,
      Number(song.isExplicit),
    ],
  );
}

export function getCachedSong(
  providerTrackId: string,
  isrc?: string,
): MusicTrack | null {
  const song = db.getFirstSync<MusicTrack>(
    `
      SELECT
        id AS providerTrackId,
        provider,
        title,
        artist,
        album,
        artwork_url AS artworkUrl,
        durationMs,
        isrc,
        is_explicit AS isExplicit
      FROM songs
      WHERE id = ?
    `,
    [providerTrackId],
  );
  if (song) {
    return { ...song, isExplicit: Boolean(song.isExplicit) };
  }

  if (!isrc) {
    return null;
  }

  const songWithMatchingIsrc = db.getFirstSync<MusicTrack>(
    `
      SELECT
        id AS providerTrackId,
        provider,
        title,
        artist,
        album,
        artwork_url AS artworkUrl,
        durationMs,
        isrc,
        is_explicit AS isExplicit
      FROM songs
      WHERE isrc = ?
    `,
    [isrc],
  );

  return songWithMatchingIsrc
    ? {
        ...songWithMatchingIsrc,
        isExplicit: Boolean(songWithMatchingIsrc.isExplicit),
      }
    : null;
}

export function createTag(name: string, color?: string): SongTag {
  const normalizedName = name.trim().toLowerCase();
  if (!normalizedName) {
    throw new Error("Tag name cannot be empty.");
  }
  const existingTag = db.getFirstSync<SongTag>(
    "SELECT id, name, color FROM tags WHERE name = ?",
    [normalizedName],
  );

  if (existingTag) {
    return existingTag;
  }

  const tagColor = color ?? randomTagColor();
  if (!HEX_COLOR.test(tagColor)) {
    throw new Error("Tag color must be a six-digit hex color.");
  }
  const insertResult = db.runSync(
    "INSERT INTO tags (name, color, last_used_at) VALUES (?, ?, ?)",
    [normalizedName, tagColor, Date.now()],
  );
  notifySongTagsChanged("");
  notifyTagSummariesChanged();
  return {
    id: insertResult.lastInsertRowId,
    name: normalizedName,
    color: tagColor,
  };
}

export function deleteTag(tagId: SongTag["id"]) {
  const songs = db.getAllSync<{ song_id: string }>(
    "SELECT song_id FROM song_tags WHERE tag_id = ?",
    [tagId],
  );
  db.withTransactionSync(() => {
    db.runSync("DELETE FROM tags WHERE id = ?", [tagId]);
    const now = Date.now();
    songs.forEach(({ song_id }) => {
      db.runSync("UPDATE songs SET last_tagged_at = ? WHERE id = ?", [
        now,
        song_id,
      ]);
    });
  });
  notifySongTagsChanged("");
  songs.forEach(({ song_id }) => notifySongTagsChanged(song_id));
  if (songs.length > 0) notifyRecentlyTaggedChanged();
  notifyTagSummariesChanged();
}

export function updateTag(tag: SongTag): void {
  const name = tag.name.trim().toLowerCase();

  if (!name) {
    throw new Error("Tag name cannot be empty.");
  }
  if (!HEX_COLOR.test(tag.color)) {
    throw new Error("Tag color must be a six-digit hex color.");
  }

  const duplicate = db.getFirstSync<{ id: number }>(
    "SELECT id FROM tags WHERE name = ? AND id != ?",
    [name, tag.id],
  );
  if (duplicate) {
    throw new Error("A tag with that name already exists.");
  }

  const result = db.runSync(
    "UPDATE tags SET name = ?, color = ? WHERE id = ?",
    [name, tag.color, tag.id],
  );
  if (!result.changes) {
    throw new Error("Tag no longer exists.");
  }

  const songs = db.getAllSync<{ song_id: string }>(
    "SELECT song_id FROM song_tags WHERE tag_id = ?",
    [tag.id],
  );
  notifySongTagsChanged("");
  songs.forEach(({ song_id }) => notifySongTagsChanged(song_id));
  notifyTagSummariesChanged();
}

export function setTag(
  song: MusicTrack,
  tagId: SongTag["id"],
  isEnabled: boolean,
) {
  if (!db.getFirstSync("SELECT id FROM tags WHERE id = ?", [tagId])) {
    return;
  }

  let changed = false;
  db.withTransactionSync(() => {
    if (isEnabled) cacheSong(song);
    const result = db.runSync(
      isEnabled
        ? "INSERT OR IGNORE INTO song_tags (song_id, tag_id) VALUES (?, ?)"
        : "DELETE FROM song_tags WHERE song_id = ? AND tag_id = ?",
      [song.providerTrackId, tagId],
    );
    changed = result.changes > 0;
    if (changed) {
      const now = Date.now();
      db.runSync("UPDATE songs SET last_tagged_at = ? WHERE id = ?", [
        now,
        song.providerTrackId,
      ]);
      db.runSync("UPDATE tags SET last_used_at = ? WHERE id = ?", [now, tagId]);
    }
  });
  if (changed) {
    notifySongTagsChanged(song.providerTrackId);
    notifyRecentlyTaggedChanged();
    notifySongsByTagChanged(tagId);
    notifyTagSummariesChanged();
  }
}

export function getTagsFromSong(
  providerTrack: Pick<MusicTrack, "providerTrackId">,
) {
  return db.getAllSync<SongTag>(
    `SELECT t.id, t.name, t.color
     FROM song_tags AS st
     JOIN tags AS t ON t.id = st.tag_id
     WHERE st.song_id = ?`,
    [providerTrack.providerTrackId],
  );
}

export function getAllTags() {
  return db.getAllSync<SongTag>(
    "SELECT id, name, color FROM tags ORDER BY name",
  );
}

export function getSongsFromTags(
  includedTagIDs: SongTag["id"][],
  excludedTagIDs: SongTag["id"][] = [],
  anyOfTagIDs: SongTag["id"][] = [],
): MusicTrack[] {
  const uniqueIncludedTagIds = [...new Set(includedTagIDs)];
  const uniqueExcludedTagIds = [...new Set(excludedTagIDs)];
  const uniqueAnyOfTagIds = [...new Set(anyOfTagIDs)];
  const placeholders = uniqueIncludedTagIds.map(() => "?").join(", ");
  const excludedPlaceholders = uniqueExcludedTagIds.map(() => "?").join(", ");
  const anyOfPlaceholders = uniqueAnyOfTagIds.map(() => "?").join(", ");
  const songs = db.getAllSync<MusicTrack>(
    `
      SELECT s.id AS providerTrackId, s.provider, s.title, s.artist, s.album,
        s.artwork_url AS artworkUrl, s.durationMs, s.isrc, s.is_explicit AS isExplicit
      FROM songs AS s
      ${
        uniqueIncludedTagIds.length
          ? `
        WHERE s.id IN (
          SELECT st.song_id
          FROM song_tags AS st
          WHERE st.tag_id IN (${placeholders})
          GROUP BY st.song_id
          HAVING COUNT(DISTINCT st.tag_id) = ?
        )
      `
          : `WHERE EXISTS (
              SELECT 1 FROM song_tags AS st WHERE st.song_id = s.id
            )`
      }
      ${
        uniqueAnyOfTagIds.length
          ? `AND EXISTS (
              SELECT 1 FROM song_tags AS st
              WHERE st.song_id = s.id
                AND st.tag_id IN (${anyOfPlaceholders})
            )`
          : ""
      }
      ${
        uniqueExcludedTagIds.length
          ? `AND NOT EXISTS (
              SELECT 1 FROM song_tags AS st
              WHERE st.song_id = s.id
                AND st.tag_id IN (${excludedPlaceholders})
            )`
          : ""
      }
    `,
    [
      ...(uniqueIncludedTagIds.length
        ? [...uniqueIncludedTagIds, uniqueIncludedTagIds.length]
        : []),
      ...uniqueAnyOfTagIds,
      ...uniqueExcludedTagIds,
    ],
  );

  return songs.map((song) => ({
    ...song,
    isExplicit: Boolean(song.isExplicit),
  }));
}

// Backups: every tag and tagged song as a JSON file the user keeps. Songs
// list their tags by name, since tag IDs differ between phones.

/** The backup file's own version. Bump it only when the file's shape changes. */
export const BACKUP_FORMAT = 1;

export type BackupTag = {
  name: string;
  color: string;
  lastUsedAt: number | null;
};

export type BackupSong = MusicTrack & {
  lastTaggedAt: number | null;
  tags: string[];
};

export type LibraryBackup = {
  app: "JamTag";
  format: number;
  exportedAt: string;
  tags: BackupTag[];
  songs: BackupSong[];
};

export function exportLibrary(): LibraryBackup {
  const tags = db.getAllSync<BackupTag>(
    "SELECT name, color, last_used_at AS lastUsedAt FROM tags ORDER BY name",
  );
  const songs = db.getAllSync<MusicTrack & { lastTaggedAt: number | null }>(
    `SELECT s.id AS providerTrackId, s.provider, s.title, s.artist, s.album,
       s.artwork_url AS artworkUrl, s.durationMs, s.isrc,
       s.is_explicit AS isExplicit, s.last_tagged_at AS lastTaggedAt
     FROM songs AS s
     WHERE EXISTS (SELECT 1 FROM song_tags AS st WHERE st.song_id = s.id)
     ORDER BY s.id`,
  );
  const songTags = db.getAllSync<{ songId: string; name: string }>(
    `SELECT st.song_id AS songId, t.name
     FROM song_tags AS st
     JOIN tags AS t ON t.id = st.tag_id
     ORDER BY t.name`,
  );

  const tagNamesBySong = new Map<string, string[]>();
  for (const { songId, name } of songTags) {
    tagNamesBySong.set(songId, [...(tagNamesBySong.get(songId) ?? []), name]);
  }

  return {
    app: "JamTag",
    format: BACKUP_FORMAT,
    exportedAt: new Date().toISOString(),
    tags,
    songs: songs.map((song) => ({
      ...song,
      isExplicit: Boolean(song.isExplicit),
      tags: tagNamesBySong.get(song.providerTrackId) ?? [],
    })),
  };
}

/**
 * Reads a backup file's text, checking everything before the database is
 * touched. Throws a message fit to show the user if it isn't a backup this
 * version can restore. Tags without a name or valid color are skipped, as are
 * songs without an ID, title or provider, and songs left with no tags. Other
 * fields are trusted, since JamTag wrote the file.
 */
export function parseLibraryBackup(text: string): LibraryBackup {
  const notABackup = "This file isn't a JamTag backup.";
  let backup: LibraryBackup;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new Error(notABackup);
  }
  if (
    backup?.app !== "JamTag" ||
    typeof backup.format !== "number" ||
    !Array.isArray(backup.tags) ||
    !Array.isArray(backup.songs)
  ) {
    throw new Error(notABackup);
  }
  if (backup.format > BACKUP_FORMAT) {
    throw new Error(
      "This backup is from a newer version of JamTag. Update the app to restore it.",
    );
  }

  const tags = new Map<string, BackupTag>();
  for (const tag of backup.tags) {
    if (typeof tag?.name !== "string" || typeof tag.color !== "string") {
      continue;
    }
    const name = tag.name.trim().toLowerCase();
    if (!name || tags.has(name) || !HEX_COLOR.test(tag.color)) continue;
    tags.set(name, { ...tag, name });
  }

  const songs = new Map<string, BackupSong>();
  for (const song of backup.songs) {
    const id = song?.providerTrackId;
    if (!id || !song.title || songs.has(id) || !Array.isArray(song.tags)) {
      continue;
    }
    if (song.provider !== "spotify" && song.provider !== "appleMusic") continue;

    const songTags = [
      ...new Set(song.tags.map((name) => String(name).trim().toLowerCase())),
    ].filter((name) => tags.has(name));
    if (songTags.length) songs.set(id, { ...song, tags: songTags });
  }

  return { ...backup, tags: [...tags.values()], songs: [...songs.values()] };
}

/**
 * Replaces every tag, song and song tag with the backup's, in one
 * transaction: if anything fails, nothing changes.
 */
export function replaceLibrary(backup: LibraryBackup) {
  db.withTransactionSync(() => {
    db.execSync("DELETE FROM song_tags; DELETE FROM tags; DELETE FROM songs;");
    for (const tag of backup.tags) {
      db.runSync(
        "INSERT INTO tags (name, color, last_used_at) VALUES (?, ?, ?)",
        [tag.name, tag.color, tag.lastUsedAt],
      );
    }
    for (const song of backup.songs) {
      cacheSong(song);
      db.runSync("UPDATE songs SET last_tagged_at = ? WHERE id = ?", [
        song.lastTaggedAt,
        song.providerTrackId,
      ]);
      for (const name of song.tags) {
        db.runSync(
          "INSERT INTO song_tags (song_id, tag_id) SELECT ?, id FROM tags WHERE name = ?",
          [song.providerTrackId, name],
        );
      }
    }
  });
  notifyAllChanged();
}
