#!/bin/sh
# Docker creates ./data and ./attachments as root. Hand them to the unprivileged user "node",
# then run the app as that user.
set -e
if [ "$(id -u)" = 0 ]; then
  mkdir -p /app/data /app/attachments
  chown -R node:node /app/data /app/attachments
  exec setpriv --reuid=node --regid=node --init-groups "$@"
fi
exec "$@"
