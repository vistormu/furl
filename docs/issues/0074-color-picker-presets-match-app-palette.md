# sticker color picker presets do not match active app palette

status: done
category: improve

in workspace setup and settings, opening the color picker for a cube face sticker always offers the puzzle's classic `defaultStickerColors` as the six face presets, even when a different global cube palette (`furl`, `pastel`, `high contrast`, `japanese`, `retro`) is active in `/settings`.

wanted:
- the six face presets in the sticker color picker match the active global palette's face colors (keeping puzzle defaults under `classic`, and keeping the two extra sticker presets).
- background color presets stay unchanged.

candidate: v0.7.4
