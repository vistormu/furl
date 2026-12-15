# settings page has no preset sticker color palettes for all cubes

status: closed
category: add

sticker colors can only be customized face by face per workspace, with no app-wide way to switch all cubes to a preferred color palette preset.

wanted: add a setting in `/settings` to choose a preset sticker color palette applied across all cubes, and update window banners and the 6-sticker color strip in the top header to match the active palette.

decisions (agreed):
- presets: `classic` (default western), `furl` (custom western), `pastel` (punchy western with pink), `high contrast` (bright western), `japanese` (classic hues in japanese layout), and `retro` (deeper western). [the palette definitions](../../src/domain/palette.ts) hold the approved face and banner hex values. `classic` and `japanese` retain the original banners. the other presets use white banner text at 4.5:1 or higher.
- persistence: synced across devices via IndexedDB + SQLite sync (alongside workspaces/guides).
- precedence: per-workspace custom `stickerColors` ([0048](0048-custom-sticker-colors-in-cube-settings.md)) continue to override the active global preset on workspaces that explicitly set them; uncustomized workspaces, puzzle thumbnails, window banners, and the top header 6-sticker strip follow the active global preset.
