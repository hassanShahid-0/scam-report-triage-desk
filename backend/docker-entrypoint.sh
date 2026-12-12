#!/bin/sh
# Apply migrations, seed synthetic demo data on an empty database, then start the API.
set -e
echo "Running database migrations..."
node node_modules/typeorm/cli.js -d dist/database/data-source.js migration:run
echo "Seeding (skipped automatically if users already exist)..."
node dist/database/seeds/seed.js
echo "Starting SRTD API..."
exec node dist/main.js
