#!/bin/sh
# Updates the installation in ~/.config/vintilha to a published version: .github/workflows/deploy.yml
# runs it on the server, with the checkout already on that version's tag.
#
#   scripts/deploy.sh 0.1.0-beta
#
# "docker compose up" alone would replace the containers before migrating. Here the running version
# is only touched after the copy of the database and the migrations succeed.
set -eu

version=${1-}
case $version in
  '' | [!A-Za-z0-9]* | *[!A-Za-z0-9._-]*)
    echo "Usage: scripts/deploy.sh VERSION, for example 0.1.0-beta" >&2
    exit 1
    ;;
esac
cd "$(dirname "$0")/.."
directory=$HOME/.config/vintilha
file=$directory/vintilha.env
umask 077

# The environment wins over the file, which keeps the running version until the migrations pass.
export VINTILHA_IMAGE_TAG="$version"
compose() { docker compose -f compose.production.yaml --env-file "$file" "$@"; }

services=$(compose config --services)
compose pull --quiet

# Undoes a deploy; it is not the backup, which goes to another place. The last five are kept.
if printf '%s\n' "$services" | grep -qx postgres; then
  compose up -d --wait postgres
  mkdir -p "$directory/backups"
  dump=$directory/backups/$(date -u +%Y-%m-%dT%H-%M-%SZ)-before-$version.dump
  trap 'rm -f "$dump.partial"' EXIT
  compose exec -T postgres pg_dump -U postgres -Fc vintilha >"$dump.partial"
  mv "$dump.partial" "$dump"
  LC_ALL=C ls -r "$directory/backups" | grep '\.dump$' | tail -n +6 |
    while read -r old; do rm "$directory/backups/$old"; done
fi

compose run --rm -T migrate

# Only now: a manual "up" never goes back to the previous version, nor forward without migrating.
{
  grep -v '^VINTILHA_IMAGE_TAG=' "$file"
  echo "VINTILHA_IMAGE_TAG=$version"
} >"$file.next"
mv "$file.next" "$file"

compose up -d --wait --remove-orphans
# The proxy keeps running when only its file changed.
compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
echo "Version $version is running."
