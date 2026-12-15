# news see more control uses a button style and spawns duplicate back buttons

status: closed
category: fix

clicking `see more` in the homepage `news` box spawns a `back` button with a background in the `changelog` window banner (violating [0059](0059-no-background-buttons-in-banners.md)) while also turning `see more` itself into a second `back` button. the `see more` control also uses a button style instead of a plain link.

wanted: render `see more` (and its toggled `back` state) as a plain blue link, and remove the `back` button from the `changelog` banner.
