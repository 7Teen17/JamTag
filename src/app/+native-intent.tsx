export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  try {
    const url = new URL(path, "jamtag://");

    if (url.hostname === "spotify-auth" || url.pathname === "/spotify-auth") {
      return "/";
    }
  } catch {
    return path;
  }

  return path;
}
