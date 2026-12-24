// The worlds on this site. The first is at the site's own address, and any others are at /w/<id>/.
// To add one, import its theme and put it in the list. See "Worlds and themes" in the README.
import marlowFlats from "./themes/marlow-flats/theme.js";
import vessmark from "./themes/vessmark/theme.js";

export const WORLDS = [vessmark, marlowFlats];

/** Where a world lives: "" for the first, so its page is at / and its API at /api/world. */
export const basePath = (id, worlds = WORLDS) => (id === worlds[0].id ? "" : `/w/${id}`);

/** Split a path into the world it is about and the rest. `world` is undefined if there is no such world. */
export function findWorld(pathname, worlds = WORLDS) {
  const [, id, rest] = pathname.match(/^\/w\/([^/]*)(.*)$/) ?? [];
  if (id === undefined) return { world: worlds[0], path: pathname };
  return { world: worlds.find((w) => w.id === id), path: rest || "/" };
}
