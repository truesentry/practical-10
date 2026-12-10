#!/usr/bin/env bash
set -euo pipefail
docker run -d --name booking-registry -p 127.0.0.1:5000:5000 registry:2.8.3 >/dev/null
curl -fsS --retry 15 --retry-connrefused --retry-delay 1 http://127.0.0.1:5000/v2/ >/dev/null
