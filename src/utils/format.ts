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
