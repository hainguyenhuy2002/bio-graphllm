#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

if [[ ! -r .env ]]; then
  printf '%s\n' 'Create .env from .env.example before starting the app.' >&2
  exit 1
fi
source ./.env

case "${1:-web}" in
  web)
    : "${DSPI_UPSTREAM:?Set DSPI_UPSTREAM in .env}"
    export DSPI_UPSTREAM
    exec python -m uvicorn app:app --host "${ATLAS_HOST:-127.0.0.1}" --port "${ATLAS_PORT:-4173}"
    ;;
  tunnel)
    : "${NGROK_URL:?Set NGROK_URL in .env}"
    : "${NGROK_AUTHTOKEN:?Set NGROK_AUTHTOKEN in .env}"
    export NGROK_AUTHTOKEN
    exec "${NGROK_BIN:-ngrok}" http "${ATLAS_PORT:-4173}" --url "$NGROK_URL"
    ;;
  *)
    printf '%s\n' 'Usage: bash start.sh [web|tunnel]' >&2
    exit 2
    ;;
esac
