# sequence autocomplete dropdown jumps to top of markdown editor

status: open
category: fix

when typing `$` inside a furl embed block in the guide markdown editor (`edit` tab) after scrolled or wrapped paragraphs, the sequence autocomplete dropdown appears at the top of the editor instead of anchored near the caret.

expected:
- the autocomplete popup is positioned below the actual visual caret coordinates inside `.guide-editor`, accounting for soft line-wrapping and `textarea.scrollTop`, and clamped within the editor bounds.

candidate: v0.7.4
