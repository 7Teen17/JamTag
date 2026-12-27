// The Create screen's three filters, in the order they're shown: the rows,
// the help popup and the hold menu. getSongsFromTags takes them in the order
// all, none, any.
export const TAG_MODES = [
  {
    value: "any",
    label: "Songs with",
    description: "At least one of these tags.",
  },
  {
    value: "none",
    label: "Exclude",
    description: "Songs with none of these tags.",
  },
  {
    value: "all",
    label: "Require",
    description: "Songs with every one of these tags.",
  },
] as const;

export type TagMode = (typeof TAG_MODES)[number]["value"];
