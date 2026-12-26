#!/usr/bin/env bash
# Daily backup to Cloudflare R2: the whole database, encrypted with age, and the private objects,
# which the application already encrypted. Retention belongs to the bucket's lifecycle rules.
#
#   backup.sh cron              checks the configuration and waits for the schedule
#   backup.sh run               one backup now
#   backup.sh fetch <path>      writes one object of the backup bucket to stdout
#   backup.sh restore-storage   copies the objects back to the application's bucket
set -Eeuo pipefail

log() { printf '%s [backup] %s\n' "$(date '+%Y-%m-%dT%H:%M:%S%z')" "$*" >&2; }
fail() {
  log "ERROR: $*"
  exit 1
}

# Names only: a value never reaches the log.
check() {
  local missing=() name
  for name in PGHOST PGUSER PGPASSWORD PGDATABASE OBJECT_STORAGE_ENDPOINT OBJECT_STORAGE_REGION \
    OBJECT_STORAGE_BUCKET OBJECT_STORAGE_ACCESS_KEY_ID OBJECT_STORAGE_SECRET_ACCESS_KEY \
    R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET BACKUP_AGE_RECIPIENT; do
    [[ -n "${!name:-}" ]] || missing+=("$name")
  done
  ((${#missing[@]} == 0)) || fail "missing variables: ${missing[*]}"
  [[ "$BACKUP_AGE_RECIPIENT" == age1* ]] ||
    fail "BACKUP_AGE_RECIPIENT must be an age public key (age1...)"
}

# Remotes come from the environment only: no credential is written to a file.
configure_rclone() {
  export RCLONE_CONFIG=/dev/null
  export RCLONE_CONFIG_R2_TYPE=s3
  export RCLONE_CONFIG_R2_PROVIDER="${R2_PROVIDER:-Cloudflare}"
  export RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID"
  export RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
  # R2_ENDPOINT and R2_PROVIDER exist to rehearse against another S3 service.
  export RCLONE_CONFIG_R2_ENDPOINT="${R2_ENDPOINT:-https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com}"
  export RCLONE_CONFIG_R2_REGION=auto
  # The token reaches only this bucket; without this, rclone would try to create it.
  export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true

  export RCLONE_CONFIG_APP_TYPE=s3
  export RCLONE_CONFIG_APP_PROVIDER=Other
  export RCLONE_CONFIG_APP_ACCESS_KEY_ID="$OBJECT_STORAGE_ACCESS_KEY_ID"
  export RCLONE_CONFIG_APP_SECRET_ACCESS_KEY="$OBJECT_STORAGE_SECRET_ACCESS_KEY"
  export RCLONE_CONFIG_APP_ENDPOINT="$OBJECT_STORAGE_ENDPOINT"
  export RCLONE_CONFIG_APP_REGION="$OBJECT_STORAGE_REGION"
  export RCLONE_CONFIG_APP_FORCE_PATH_STYLE="${OBJECT_STORAGE_FORCE_PATH_STYLE:-false}"
  export RCLONE_CONFIG_APP_NO_CHECK_BUCKET=true
}

# Optional Healthchecks.io ping; a failed ping never fails the backup.
ping_healthcheck() {
  [[ -n "${BACKUP_HEALTHCHECK_URL:-}" ]] || return 0
  curl -fsS -m 10 --retry 3 -o /dev/null "${BACKUP_HEALTHCHECK_URL}${1:-}" 2>/dev/null ||
    log "warning: the healthcheck could not be reached"
}

partial=""
on_error() {
  local status=$?
  trap - ERR
  log "ERROR: backup failed (exit ${status})"
  [[ -z "$partial" ]] || rclone deletefile "$partial" 2>/dev/null || true
  ping_healthcheck /fail
  exit "$status"
}

# Nothing touches the disk. With pipefail, a failed pg_dump stops here, before the object gets its
# final name. Owners and grants stay in the dump: the restricted roles and RLS depend on them.
backup_database() {
  local name daily
  name="${PGDATABASE}-$(date +%Y-%m-%dT%H%M).dump.age"
  daily="r2:${R2_BUCKET}/postgres/daily/${name}"
  partial="${daily}.partial"
  pg_dump --format=custom | age --recipient "$BACKUP_AGE_RECIPIENT" | rclone rcat "$partial"
  rclone moveto "$partial" "$daily"
  partial=""
  log "database sent: postgres/daily/${name}"
  if [[ "$(date +%d)" == "01" ]]; then
    rclone copyto "$daily" "r2:${R2_BUCKET}/postgres/monthly/${name}"
    log "monthly copy: postgres/monthly/${name}"
  fi
}

# "copy", never "sync": an object deleted by mistake survives in the backup.
copy_objects() { rclone copy "$1" "$2" --stats-one-line --stats-log-level NOTICE; }

command="${1:-cron}"
check
configure_rclone
app="app:${OBJECT_STORAGE_BUCKET}"
objects="r2:${R2_BUCKET}/storage"
case "$command" in
  cron)
    log "scheduled every day at 03:00 (${TZ:-UTC})"
    exec supercronic -passthrough-logs /etc/vintilha-backup.crontab
    ;;
  run)
    trap on_error ERR
    ping_healthcheck /start
    # After the database: every object the dump refers to is then already in the source bucket.
    backup_database
    copy_objects "$app" "$objects"
    ping_healthcheck
    log "backup finished"
    ;;
  fetch)
    [[ -n "${2:-}" ]] || fail "give the object path, for example postgres/daily/<file>"
    rclone cat "r2:${R2_BUCKET}/${2#/}"
    ;;
  restore-storage)
    copy_objects "$objects" "$app"
    log "objects restored"
    ;;
  *) fail "use cron, run, fetch <path> or restore-storage" ;;
esac
