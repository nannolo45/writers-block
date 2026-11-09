/** One saved snapshot of a note. */
export interface Version {
  id: string;
  name: string;
  note: string; // optional description
  author: string;
  created: string; // ISO date
  modified: string; // ISO date: last time its name or description changed
  order: number; // manual order: higher = higher in the list. New versions get the current time.
  content: string; // the full text of the note when saved
  folder: string; // Folder.id, or "" for no folder
  star?: boolean; // marked as a favourite
  color?: string; // a hex colour, if it has one
}

/** A named group of versions, per note. */
export interface Folder {
  id: string;
  name: string;
  color?: string; // a hex colour, if the folder has one
}
