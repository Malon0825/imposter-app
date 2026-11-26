// 2.0 art loading. scripts/prepare-art.py writes public/art/v2/manifest.json:
// every shipped file with its size, and the files in each loading group.
// Screens ask for art by name; anything not shipped yet resolves to null so
// the screen draws its fallback. Phases preload the next phase's art
// (BUILD-SPEC.md §5, §7), and a phase change never waits on an image.
import { useSyncExternalStore } from "react";
import type { Look, Pose } from "./looks";

const BASE = "/art/v2/";

export interface Manifest {
  version: 1;
  files: Record<string, { bytes: number; w: number; h: number }>;
  groups: Record<string, string[]>;
}

let manifest: Manifest | null = null;
let request: Promise<Manifest | null> | null = null;
const listeners = new Set<() => void>();

export function loadManifest(): Promise<Manifest | null> {
  request ??= fetch(`${BASE}manifest.json`)
    .then((r) => (r.ok ? (r.json() as Promise<Manifest>) : null))
    .catch(() => null)
    .then((m) => {
      manifest = m;
      for (const listener of listeners) listener();
      return m;
    });
  return request;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadManifest();
  return () => listeners.delete(listener);
}

/** The manifest once it has loaded (null until then, or if it is missing). */
export function useManifest(): Manifest | null {
  return useSyncExternalStore(subscribe, () => manifest);
}

/** The URL of a shipped piece, e.g. artUrl("room-back"), or null. */
export function artUrl(name: string, m: Manifest | null = manifest): string | null {
  const file = `${name}.webp`;
  return m?.files[file] ? BASE + file : null;
}

export const lookArt = (look: Look, pose: Pose, m: Manifest | null = manifest) =>
  artUrl(`${look}-${pose}`, m);

const warmed = new Set<string>();
function warm(url: string) {
  if (warmed.has(url)) return;
  warmed.add(url);
  const img = new Image();
  img.decoding = "async";
  img.src = url;
}

/** Fetch pieces ahead of time, by name. Unknown names are skipped. */
export function preload(names: string[]) {
  void loadManifest().then((m) => {
    for (const name of names) {
      const url = artUrl(name, m);
      if (url) warm(url);
    }
  });
}

/** Fetch a whole small group ("table", "roles", "results", "end"). The big
 * groups (cards, topics, looks) are fetched by name, only what is needed. */
export function preloadGroup(group: "table" | "roles" | "results" | "end" | "rules") {
  void loadManifest().then((m) => {
    for (const file of m?.groups[group] ?? []) warm(BASE + file);
  });
}

/** The poses a seated player needs now; verdict poses load during voting. */
export function preloadLooks(looks: Look[], poses: Pose[]) {
  preload(looks.flatMap((look) => poses.map((pose) => `${look}-${pose}`)));
}
