#!/usr/bin/env bash
# Rehearses backup and restore with synthetic data and no R2 account: pnpm backup:rehearse.
# It runs the services of compose.production.yaml in a disposable project. A second Garage stands in
# for R2, and the restore goes to empty volumes, as on a new server.
set -Eeuo pipefail
cd "$(dirname "$0")/../.."

project="vintilha-rehearsal-$$"
work="$(mktemp -d)"
r2="${project}-r2"
compose() {
  docker compose --progress quiet --env-file "$work/env" --project-name "$project" \
    --file compose.production.yaml "$@"
}
cleanup() {
  local status=$?
  docker rm --force --volumes "$r2" >/dev/null 2>&1 || true
  compose --profile '*' down --volumes >/dev/null 2>&1 || true
  docker image rm "$project-backup:rehearsal" >/dev/null 2>&1 || true
  rm -rf "$work"
  ((status == 0)) || echo "Rehearsal FAILED." >&2
}
trap cleanup EXIT
fail() {
  echo "$*" >&2
  exit 1
}
hex() { openssl rand -hex "$1"; }

docker build --quiet --target backup --tag "$project-backup:rehearsal" . >/dev/null
age_tool() { docker run --rm --interactive --entrypoint "$1" "$project-backup:rehearsal" "${@:2}"; }
age_tool age-keygen >"$work/age.key" 2>/dev/null

r2_id="GK$(hex 16)" r2_secret="$(hex 32)"
umask 077
cat >"$work/env" <<EOF
COMPOSE_PROFILES=bundled,backup
VINTILHA_IMAGE_REPOSITORY=$project
VINTILHA_IMAGE_TAG=rehearsal
APP_URL=http://localhost:3000
AUTH_SECRET=$(hex 32)
INSTALLATION_ID=00000000-0000-4000-8000-000000000001
POSTGRES_PASSWORD=$(hex 32)
POSTGRES_HOST_PORT=0
POSTGRES_WEB_PASSWORD=$(hex 32)
POSTGRES_WORKER_PASSWORD=$(hex 32)
POSTGRES_MIGRATOR_PASSWORD=$(hex 32)
OBJECT_STORAGE_ENDPOINT=http://garage:3900
OBJECT_STORAGE_REGION=us-east-1
OBJECT_STORAGE_BUCKET=vintilha-private
OBJECT_STORAGE_ACCESS_KEY_ID=GK$(hex 16)
OBJECT_STORAGE_SECRET_ACCESS_KEY=$(hex 32)
OBJECT_STORAGE_FORCE_PATH_STYLE=true
R2_ACCOUNT_ID=rehearsal
R2_ACCESS_KEY_ID=$r2_id
R2_SECRET_ACCESS_KEY=$r2_secret
R2_BUCKET=vintilha-backups
BACKUP_AGE_RECIPIENT=$(sed -n 's/^# public key: //p' "$work/age.key")
EOF

backup() {
  compose run --rm --no-deps -T -e R2_ENDPOINT="http://$r2:3900" -e R2_PROVIDER=Other backup "$@"
}
# rclone with the credentials the backup service receives: app: is the application, r2: the stand-in.
objects() {
  compose run --rm --no-deps -T -e R2="http://$r2:3900" --entrypoint bash backup -c '
    export RCLONE_CONFIG=/dev/null RCLONE_S3_PROVIDER=Other RCLONE_S3_FORCE_PATH_STYLE=true
    export RCLONE_CONFIG_APP_TYPE=s3 RCLONE_CONFIG_APP_ENDPOINT="$OBJECT_STORAGE_ENDPOINT" \
      RCLONE_CONFIG_APP_REGION="$OBJECT_STORAGE_REGION" \
      RCLONE_CONFIG_APP_ACCESS_KEY_ID="$OBJECT_STORAGE_ACCESS_KEY_ID" \
      RCLONE_CONFIG_APP_SECRET_ACCESS_KEY="$OBJECT_STORAGE_SECRET_ACCESS_KEY"
    export RCLONE_CONFIG_R2_TYPE=s3 RCLONE_CONFIG_R2_ENDPOINT="$R2" RCLONE_CONFIG_R2_REGION=auto \
      RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" \
      RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
    exec rclone "$@"' rclone "$@"
}
sql() { compose exec -T postgres psql -XAtq -v ON_ERROR_STOP=1 -U postgres -d vintilha "$@"; }

echo "Starting PostgreSQL and Garage from compose.production.yaml..."
compose up --detach --wait postgres garage
mkdir "$work/r2"
sed 's/^s3_region = .*/s3_region = "auto"/' docker/garage/garage.toml >"$work/r2/garage.toml"
docker run --detach --name "$r2" --network "${project}_default" --volume "$work/r2:/etc/garage:ro" \
  --tmpfs /var/lib/garage --env GARAGE_CONFIG_FILE=/etc/garage/garage.toml \
  --env GARAGE_RPC_SECRET="$(hex 32)" --env GARAGE_DEFAULT_BUCKET=vintilha-backups \
  --env GARAGE_DEFAULT_ACCESS_KEY="$r2_id" --env GARAGE_DEFAULT_SECRET_KEY="$r2_secret" \
  "$(compose config --format json | node -p 'JSON.parse(require("fs").readFileSync(0)).services.garage.image')" \
  /garage server --single-node --default-bucket >/dev/null
for _ in {1..60}; do docker exec "$r2" /garage health >/dev/null 2>&1 && break || sleep 0.5; done

# Forced RLS and a grant: both must survive, or the application could not use the restored database.
roles="CREATE ROLE vintilha_web LOGIN;"
sql -c "$roles" -c "
  CREATE TABLE sample (id int PRIMARY KEY, body text);
  ALTER TABLE sample ENABLE ROW LEVEL SECURITY; ALTER TABLE sample FORCE ROW LEVEL SECURITY;
  GRANT SELECT ON sample TO vintilha_web;
  INSERT INTO sample SELECT n, md5(n::text) FROM generate_series(1, 5000) n;"
fingerprint() {
  sql -c "SELECT count(*), md5(string_agg(id || body, ',' ORDER BY id)) FROM sample" \
    -c "SELECT relforcerowsecurity, relacl FROM pg_class WHERE relname = 'sample'"
}
before="$(fingerprint)"
# One small object and one large enough for a multipart copy.
head -c 1000 /dev/urandom >"$work/small"
head -c 210000000 /dev/zero | openssl enc -aes-256-ctr -pass "pass:$(hex 16)" -nosalt 2>/dev/null >"$work/large"
for name in small large; do objects rcat "app:vintilha-private/tenants/synthetic/$name" <"$work/$name"; done

backup run
file="$(objects lsf r2:vintilha-backups/postgres/daily)"
[[ "$file" =~ ^vintilha-[0-9T-]+\.dump\.age$ ]] || fail "Unexpected daily backups: $file"

echo "Erasing both volumes and restoring..."
compose rm --stop --force postgres garage >/dev/null
docker volume rm "${project}_postgres_data" "${project}_garage_data" >/dev/null
compose up --detach --wait postgres garage
[[ -z "$(objects lsf --recursive --files-only app:vintilha-private)" ]] || fail "The new bucket is not empty."
sql -c "$roles"
backup fetch "postgres/daily/$file" >"$work/dump.age"
docker run --rm --interactive --volume "$work/age.key:/age.key:ro" --user 0 --entrypoint age \
  "$project-backup:rehearsal" --decrypt -i /age.key <"$work/dump.age" |
  compose exec -T postgres pg_restore -U postgres -d vintilha --exit-on-error --single-transaction
backup restore-storage

[[ "$(fingerprint)" == "$before" ]] || fail "The restored database differs."
for name in small large; do
  objects cat "app:vintilha-private/tenants/synthetic/$name" | cmp - "$work/$name" ||
    fail "The restored object differs: $name"
done
echo "Rehearsal finished: database, grants, RLS and objects are identical after the restore."
