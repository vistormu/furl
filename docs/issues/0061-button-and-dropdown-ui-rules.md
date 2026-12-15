# buttons and dropdowns lack consistent ui rules

status: closed
category: improve

buttons and dropdowns are styled inconsistently across views because there is no documented taxonomy of canonical button styles and where each belongs (see [0059](0059-no-background-buttons-in-banners.md) and [0060](0060-news-see-more-link-and-changelog-back.md)).

wanted: define and apply ui rules in `docs/design.md` and across the app around four canonical button styles:
- stateful buttons, like `invert` in the workspace.
- dropdown list controls, like `mirror` in the workspace.
- table header controls, like `library` in the workspace.
- iconizable buttons for common actions (`add`, `delete`, `edit`, and similar) rendered without a background in headers, list items, and banners, and with a background only in standalone button controls like the d-pad.
