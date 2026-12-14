# releasing a version does not update homepage news or pin homelab

status: done
category: improve

`just release` only creates and pushes a git tag. it does not bump the package version, update the marketing homepage news, commit, push, or pin the homelab version, so the homepage news still shows `v0.6.0` even though `v0.6.3` is the latest release.

wanted: a release script that bumps the version, updates the furl homepage with the new changes, commits, pushes, tags, and pins the homelab version to the new release.

candidate: v0.7.0
