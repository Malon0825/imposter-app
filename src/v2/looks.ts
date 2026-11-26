// The 12 character looks (party-core `LOOKS`). A look is never a role.
// Art: design/v2-3d-v1/ASSET-PROMPTS.md; files: public/art/v2/<look>-<pose>.webp.
export const LOOKS = [
  "beret",
  "brooch",
  "moustache",
  "glasses",
  "cravat",
  "monocle",
  "pearls",
  "bowtie",
  "newsboy",
  "leather",
  "fan",
  "carnation",
] as const;
export type Look = (typeof LOOKS)[number];

/** seat: listening; talk: their turn; caught / cheer: verdicts; portrait: tiles. */
export type Pose = "seat" | "talk" | "caught" | "cheer" | "portrait";

export const isLook = (value: unknown): value is Look =>
  typeof value === "string" && (LOOKS as readonly string[]).includes(value);
