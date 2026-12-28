#!/bin/sh
# Creates the configuration of an installation in a directory: vintilha.env, with every secret, and
# the two encryption keys in keys/.
#
#   scripts/new-env.sh ~/.config/vintilha                               # this computer
#   scripts/new-env.sh ~/.config/vintilha https://vintilha.example.org  # a server
#
# vintilha.env is .env.example, which stays the only list of variables, with the secrets filled in.
set -eu

usage='Usage: scripts/new-env.sh DIRECTORY [URL]

URL is where Vintilha is opened: https://your.domain on a server, or http://localhost:PORT on this
computer (default: http://localhost:3000).'
fail() { printf '%s\n' "$@" >&2; exit 1; }

if [ "${1-}" = --help ]; then
  printf '%s\n' "$usage"
  exit 0
fi
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then fail "$usage"; fi
directory=$1
file=$directory/vintilha.env
keys=$directory/keys
url=${2:-http://localhost:3000}

invalid="Give the address as https://your.domain or http://localhost:PORT, with no path ($url)."
port=3000
case $url in
  https://*) host=${url#https://} ;;
  http://localhost:* | http://127.0.0.1:*)
    host=${url#http://}
    port=${url##*:}
    case $port in '' | *[!0-9]*) fail "$invalid" ;; esac
    ;;
  *) fail "$invalid" ;;
esac
case $host in '' | *[!A-Za-z0-9.:-]*) fail "$invalid" ;; esac

# They would need escaping in the file or in sed.
case $directory in *[\|\&\\\$\'\"\#]*) fail "Choose a directory without | & \\ \$ # or quotes." ;; esac

# Never replaced: a new key or INSTALLATION_ID would not open the data already stored.
[ ! -e "$file" ] || fail "$file already exists; it will not be overwritten."
for key in "$keys/kek.bin" "$keys/identity-index.bin"; do
  [ ! -e "$key" ] || fail "$key already exists; restore the configuration that belongs to it."
done
command -v openssl >/dev/null || fail "openssl is required."

hex() { openssl rand -hex 32; }
auth=$(hex)
postgres=$(hex)
web=$(hex)
worker=$(hex)
migrator=$(hex)
storage=$(hex)
storage_id=$(openssl rand -hex 16)
installation=$( (uuidgen 2>/dev/null || cat /proc/sys/kernel/random/uuid) | tr 'A-F' 'a-f')
[ -n "$installation" ] || fail "uuidgen is required."

umask 077
mkdir -p "$keys"
# Compose looks for the keys in ~/.config/vintilha unless the file names another directory.
place=$(cd "$directory" && pwd)
[ "$place" != "$HOME/.config/vintilha" ] || place=
trap 'rm -f "$file.partial"' EXIT
# The secrets reach sed through its input, never through arguments that "ps" would show.
sed -f /dev/stdin "$(dirname "$0")/../.env.example" >"$file.partial" <<EOF
s|^APP_URL=.*|APP_URL=$url|
s|^WEB_PORT=.*|WEB_PORT=$port|
s|^VINTILHA_CONFIG_DIR=\$|VINTILHA_CONFIG_DIR=$place|
s|^AUTH_SECRET=\$|AUTH_SECRET=$auth|
s|^INSTALLATION_ID=\$|INSTALLATION_ID=$installation|
s|^POSTGRES_PASSWORD=\$|POSTGRES_PASSWORD=$postgres|
s|^POSTGRES_WEB_PASSWORD=\$|POSTGRES_WEB_PASSWORD=$web|
s|^POSTGRES_WORKER_PASSWORD=\$|POSTGRES_WORKER_PASSWORD=$worker|
s|^POSTGRES_MIGRATOR_PASSWORD=\$|POSTGRES_MIGRATOR_PASSWORD=$migrator|
s|^OBJECT_STORAGE_ACCESS_KEY_ID=\$|OBJECT_STORAGE_ACCESS_KEY_ID=GK$storage_id|
s|^OBJECT_STORAGE_SECRET_ACCESS_KEY=\$|OBJECT_STORAGE_SECRET_ACCESS_KEY=$storage|
EOF
openssl rand -out "$keys/kek.bin" 32
openssl rand -out "$keys/identity-index.bin" 32
mv "$file.partial" "$file"

echo "Created $file and $keys"
echo "Without both the data cannot be read: keep a copy of them elsewhere."
# The containers read the keys as UID 1000; Docker Desktop, on a Mac, maps the owner by itself.
if [ "$(uname)" = Linux ] && [ "$(id -u)" != 1000 ]; then
  echo "Give the keys to the containers' user: sudo chown 1000:1000 $keys/*.bin"
fi
