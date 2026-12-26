#!/bin/sh
set -eu

attempts=0
until npx prisma migrate deploy; do
  attempts=$((attempts + 1))
  if [ "$attempts" -ge 10 ]; then
    echo "database migrations failed" >&2
    exit 1
  fi
  echo "waiting for the database before migrating..."
  sleep 2
done

npx prisma db seed
exec npx next start --hostname 0.0.0.0 --port 3000
