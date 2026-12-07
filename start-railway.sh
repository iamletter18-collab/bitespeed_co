#!/bin/sh
set -e

export PORT="${PORT:-5000}"
export BACKEND_URL="http://127.0.0.1:${PORT}"
export ML_SERVER_URL="http://127.0.0.1:5001"
export LGBM_DEVICE="${LGBM_DEVICE:-cpu}"
export TZ="${TZ:-Asia/Kolkata}"

echo "[RAILWAY] Starting ML model server on 127.0.0.1:5001..."
(cd /app/ml && PORT=5001 python3 -u model_server.py) &

echo "[RAILWAY] Starting Node backend + frontend on port ${PORT}..."
cd /app/backend
exec node server.js
