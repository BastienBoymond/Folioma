#!/usr/bin/env bash
# Replaces the instance's database with a pg_dump archive, such as one made by backup.sh.
# Usage: deploy/docker/restore-db.sh <archive.dump>
set -euo pipefail
archive=$(realpath "${1:?Usage: deploy/docker/restore-db.sh <archive.dump>}")
cd "$(dirname "$0")"

echo "The folioma database of this instance will be replaced by: $archive"
read -r -p "Type REPLACE to continue: " answer
[ "$answer" = REPLACE ] || exit 1

docker compose stop api
docker compose up -d --wait db
docker compose exec -T db dropdb -U folioma --if-exists --force folioma
docker compose exec -T db createdb -U folioma folioma
docker compose exec -T db sh -c 'cat > /tmp/restore.dump' < "$archive"
docker compose exec -T db pg_restore -U folioma -d folioma --no-owner --no-privileges \
  --exit-on-error --single-transaction /tmp/restore.dump
docker compose exec -T db rm /tmp/restore.dump
docker compose exec -T db psql -U folioma -d folioma -X -q -v ON_ERROR_STOP=1 < sql/resync-sequences.sql
docker compose up -d --wait api
echo "Database restored and API restarted."
