#!/bin/sh
# Startet als root, gibt den gemounteten Cookie-Ordner an `node` und legt dann die Rechte ab.
set -e
if [ "$(id -u)" = "0" ]; then
	mkdir -p /app/cookies
	chown -R node:node /app/cookies
	exec su-exec node "$@"
fi
exec "$@"
