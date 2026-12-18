# latex has no syntax highlighting in the markdown editor

status: done
category: improve

inline (`$...$`) and display (`$$...$$`) LaTeX math expressions render via KaTeX in the guide `read` tab, but have no syntax highlighting in the markdown `edit` tab.

wanted:
- highlight inline (`$...$`) and display (`$$...$$`) LaTeX math in `highlightGuideMarkdown` (`src/ui/guide-editor.ts`) using the same delimiter/escaping/fence rules as `src/domain/guide-math.ts` (ignoring fences, `::scratchpad`, inline code, escaped `\$`/`\$$`, currency, and `$name` references inside embed blocks).
- keep the backdrop text character-for-character identical to the `<textarea>` so caret alignment never drifts.

candidate: v0.7.4
