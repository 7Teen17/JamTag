/** A total length, e.g. "45 min" or "1 hr 26 min". */
export function formatDuration(totalMs: number) {
  const minutes = Math.floor(totalMs / 60000);
  return minutes >= 60
    ? `${Math.floor(minutes / 60)} hr ${minutes % 60} min`
    : `${minutes} min`;
}

/** e.g. "1 song" or "12 songs". */
export function songCountLabel(count: number) {
  return `${count} ${count === 1 ? "song" : "songs"}`;
}

/** e.g. "1 tag" or "12 tags". */
export function tagCountLabel(count: number) {
  return `${count} ${count === 1 ? "tag" : "tags"}`;
}

/** How long ago a time was, in whole days: "today", "yesterday", "3 days ago". */
export function daysAgoLabel(time: number) {
  const days = Math.floor((Date.now() - time) / 86_400_000);
  if (days <= 0) return "today";
  return days === 1 ? "yesterday" : `${days} days ago`;
}
