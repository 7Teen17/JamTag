import { useSyncExternalStore } from "react";
import { getTagSummariesSnapshot, subscribeTagSummaries } from "../db/db";

/** Every tag with its song count, last use and album covers. Updates live. */
export function useTagSummaries() {
  return useSyncExternalStore(subscribeTagSummaries, getTagSummariesSnapshot);
}
