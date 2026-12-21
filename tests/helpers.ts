import type { MusicTrack } from "@/src/services/music/types";

type DbModule = typeof import("@/src/db/db");
type SpotifyModule = typeof import("@/src/services/music/providers/spotify");

/**
 * Loads the app modules in a fresh module registry, so each test starts with
 * an empty database, empty caches and an empty secure store.
 *
 * Pass `{ setup: false }` to skip `setupDB()`: `rawDb` is then the same
 * database the app uses, for building an old-style schema to migrate.
 */
export function loadApp({ setup = true } = {}) {
  let db!: DbModule;
  let spotify!: SpotifyModule;
  let secureStore!: typeof import("expo-secure-store");
  let sqlite!: typeof import("expo-sqlite");

  jest.isolateModules(() => {
    db = require("@/src/db/db");
    spotify = require("@/src/services/music/providers/spotify");
    secureStore = require("expo-secure-store");
    sqlite = require("expo-sqlite");
  });
  if (setup) db.setupDB();

  return {
    db,
    spotify,
    secureStore,
    rawDb: sqlite.openDatabaseSync("music.db"),
  };
}

export function makeTrack(id: string, overrides: Partial<MusicTrack> = {}) {
  return {
    provider: "spotify",
    providerTrackId: id,
    title: `Song ${id}`,
    artist: "Artist",
    isExplicit: false,
    ...overrides,
  } satisfies MusicTrack;
}

type FakeResponse = {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
};

function toResponse({ status = 200, body = {}, headers = {} }: FakeResponse) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    headers: { get: (name: string) => headers[name] ?? null },
  } as unknown as Response;
}

/**
 * Replaces global fetch with routes keyed by "METHOD /path?query", relative to
 * https://api.spotify.com/v1. A route can be a list, used one response per call.
 * Unrouted requests fail the test. Returns the calls made, in order.
 */
export function mockSpotify(
  routes: Record<string, FakeResponse | FakeResponse[]>,
) {
  const calls: { key: string; body: any }[] = [];

  globalThis.fetch = jest.fn(
    async (url: string | URL | Request, init?: RequestInit) => {
      const path = String(url).replace("https://api.spotify.com/v1", "");
      const key = `${init?.method ?? "GET"} ${path}`;
      calls.push({
        key,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });

      const route = routes[key];
      if (!route) throw new Error(`Unexpected Spotify request: ${key}`);
      return toResponse(Array.isArray(route) ? route.shift()! : route);
    },
  ) as typeof fetch;

  return calls;
}
