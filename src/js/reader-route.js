export const BOOK_STARTUP_MS = 15000;
export const BOOK_STYLES = ["src/styles/page-flip.css", "src/styles/book.css"];
export const READ_VIEW_KEY = "reader-view";
export const COVER_ENTRY_KEY = "theorama:cover-entry";
export const COVER_ENTRY_MAX_AGE = 15000;
export const wantsBook = (hash, defaultView = "book") => hash === "#book" || (!hash && defaultView === "book");
