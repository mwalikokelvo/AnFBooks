#!/bin/sh
# Launch AnF Books on Linux. The Electron runtime and the app live next to
# this script, so there is no install step: extract the archive anywhere
# and run this file.
set -e
# Resolve symlinks first, so a shortcut such as ~/.local/bin/anf-books finds the
# Electron next to the real script rather than next to the symlink.
SELF="$0"
while [ -L "$SELF" ]; do
  LINK="$(readlink "$SELF")"
  case "$LINK" in
    /*) SELF="$LINK" ;;
    *) SELF="$(dirname "$SELF")/$LINK" ;;
  esac
done
HERE="$(cd "$(dirname "$SELF")" && pwd)"
# Chromium's SUID sandbox helper only works owned by root with mode 4755,
# which a tarball extracted by a normal user cannot provide; without it
# Electron aborts before opening. Fall back to --no-sandbox only then
# (renderer context isolation stays on in main.cjs).
if [ "$(stat -c %u:%a "$HERE/chrome-sandbox" 2>/dev/null)" = "0:4755" ]; then
  exec "$HERE/electron" "$HERE/resources/app" "$@"
else
  exec "$HERE/electron" --no-sandbox "$HERE/resources/app" "$@"
fi
