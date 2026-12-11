#!/bin/sh
# Launch AnF Books on Linux. The Electron runtime and the app live next to
# this script, so there is no install step: extract the archive anywhere
# and run this file.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
exec "$HERE/electron" "$HERE/resources/app" "$@"
