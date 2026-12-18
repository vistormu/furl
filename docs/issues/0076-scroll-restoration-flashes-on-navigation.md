# scroll restoration flashes the page on navigation

status: open
category: fix

after the scroll preservation work in [0070](0070-preserve-scroll-across-navigation-and-tabs.md), navigating between routes or tabs looks like it rerenders the page and feels noticeably flashy when scroll position is restored.

expected:
- switching tabs or navigating back restores the scroll position smoothly without a visible jump or flash.

this may be resolved or simplified alongside [0075](0075-switching-tabs-requires-scrolling-to-top.md) when rethinking how scrolling and the navbar work together.
