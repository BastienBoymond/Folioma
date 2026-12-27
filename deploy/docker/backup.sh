#!/usr/bin/env bash
# Database dump kept 14 days in ~/backups, and copied off-site when .env.backup exists next
# to this script (see backup.env.example). Schedule it with cron, see docs/self-hosting.md.
set -euo pipefail
cd "$(dirname "$0")"

backup_dir="$HOME/backups"
name="folioma-$(date +%Y%m%d-%H%M).dump"
mkdir -p "$backup_dir"
trap 'rm -f "$backup_dir/$name.partial"' EXIT
docker compose exec -T db pg_dump -U folioma -d folioma --format=custom > "$backup_dir/$name.partial"
mv "$backup_dir/$name.partial" "$backup_dir/$name"
find "$backup_dir" -name 'folioma-*.dump' -mtime +14 -delete

if [ -f .env.backup ]; then
  destination=$(sed -n 's/^BACKUP_DESTINATION=//p' .env.backup)
  docker run --rm --env-file .env.backup -v "$backup_dir:/backups:ro" rclone/rclone:1 \
    copy "/backups/$name" "$destination"
  docker run --rm --env-file .env.backup rclone/rclone:1 delete --min-age 30d "$destination"
fi
echo "$(date -Is) $name ($(du -h "$backup_dir/$name" | cut -f1))"
