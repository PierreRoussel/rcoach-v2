#!/usr/bin/env bash
# Fait lire nhost/metadata par le vrai CLI Hasura, sans rien appliquer.
# Une metadata valide pour un parseur YAML peut être refusée par lui, et bloque alors tout le déploiement.
# Prérequis : Docker et un Postgres local jetable (CHECK_DATABASE_URL). Le serveur Hasura y crée `hdb_catalog`.
set -euo pipefail

IMAGE=hasura/graphql-engine:v2.46.0
DATABASE_URL=${CHECK_DATABASE_URL:-postgres://postgres@127.0.0.1:5432/postgres}
PORT=8199
NAME=rcoach-metadata-check
ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=$(mktemp -d)
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true; rm -rf "$WORK"' EXIT

docker run -d --name "$NAME" --network host \
  -e HASURA_GRAPHQL_METADATA_DATABASE_URL="$DATABASE_URL" \
  -e HASURA_GRAPHQL_SERVER_PORT="$PORT" \
  -e HASURA_GRAPHQL_ENABLE_TELEMETRY=false \
  "$IMAGE" >/dev/null
for _ in $(seq 60); do
  curl -sf "http://127.0.0.1:$PORT/healthz" >/dev/null && break
  sleep 1
done

cp -r "$ROOT/nhost/metadata" "$WORK/metadata"
printf 'version: 3\nendpoint: http://127.0.0.1:%s\nmetadata_directory: metadata\n' "$PORT" >"$WORK/config.yaml"
if docker run --rm --network host -v "$WORK:/project" -w /project --entrypoint hasura-cli \
  "$IMAGE.cli-migrations-v3" metadata apply --dry-run --skip-update-check >"$WORK/out.log" 2>&1; then
  echo '✓ metadata lue par le CLI Hasura'
else
  echo '✗ le CLI Hasura refuse la metadata :'
  tail -5 "$WORK/out.log"
  exit 1
fi
