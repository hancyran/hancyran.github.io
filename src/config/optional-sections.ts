import type { CollectionName } from "./content-schema";

export type SectionEntries<T> = Partial<Record<CollectionName, readonly T[]>>;

/** Keeps only populated collections so renderers never create empty section wrappers. */
export function populatedSections<T>(entries: SectionEntries<T>) {
  return Object.entries(entries).filter(
    (entry): entry is [CollectionName, readonly T[]] => Array.isArray(entry[1]) && entry[1].length > 0,
  );
}
