# variable names cannot contain hyphens for kebab-case

status: done

local definition and saved reference names currently reject `-`, so kebab-case names like `$sune-left` cannot be written or autocompleted cleanly.

wanted: allow `-` inside variable and sequence reference names while keeping negative repetition counts like `(R U)-1` rejected as invalid counts.
