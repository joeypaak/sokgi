/** A name or term that Sokgi should spell right (see GLOSSARY.md: My words). */
export interface Word {
  /** Empty until it is saved. */
  id: string;
  /** The session it belongs to, or null: it is for all sessions. */
  sessionId: string | null;
  text: string;
  /** Wrong spellings that get replaced. */
  heardAs: string[];
}

/** Reads "Dockling, docking" the way people write lists, also in other languages. */
export const splitList = (text: string) =>
  text
    .split(/[,\u3001\uff0c]/)
    .map((s) => s.trim())
    .filter(Boolean);
