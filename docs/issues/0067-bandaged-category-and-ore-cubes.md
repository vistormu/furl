# bandaged category and ore cubes

status: done
category: add

bandaged cubes shared the `3x3x3 modifications` group with the shape-shifting puzzles, and only two existed.

done:
- new `bandaged` puzzle category after `3x3x3 modifications`, with a red window banner on `/puzzles`; it is the default category of `createBandaged3x3`.
- `pocket-cube` and `mondrian-cube` moved into it.
- 18 ore bandaged 3×3×3 cubes added to `BANDAGED_3X3_CATALOG` (`ore-coal`, `opal`, `obsidian`, `quartz`, `diamond`, `topaz`, `amethyst`, `sapphire`, `ruby`, `emerald`, `copper`, `iron`, `cobalt`, `nickel`, `silver`, `gold`, `platinum`, `tin`), all on the shared 2×2×2 `DBL` block with distinct partitions, each with a legal thumbnail and hero sequence from solved.
- unit tests cover the catalog, sequences and partitions; the `/puzzles` e2e checks the new window and its 20 tiles.
