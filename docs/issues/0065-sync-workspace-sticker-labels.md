# workspace sticker labels only persist in localStorage

status: closed
category: improve

per-workspace sticker labels ([0046](0046-labels-disappear-after-visiting-guide.md)) are stored only in `localStorage`, so canonical piece/position labels set in a workspace do not appear on other devices.

wanted: persist per-workspace sticker labels in the synced workspace record (IndexedDB + SQLite `/api/sync`) so labels sync across devices alongside custom sticker colors and primitives, migrating any existing `localStorage` labels cleanly.
