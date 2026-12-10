#!/usr/bin/env bash
set -euo pipefail

start() {
  local name=$1 ref=$2 environment=$3 level=$4 flags=$5 fail_health=${6:-0}
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker run -d --name "$name" -p 127.0.0.1::8080 \
    --mount "type=bind,src=$flags,dst=/config,readonly" \
    -e "APP_ENV=$environment" -e "LOG_LEVEL=$level" -e "DEMO_FAIL_HEALTH=$fail_health" "$ref" >/dev/null
  container_name=$name
  url="http://$(docker port "$name" 8080/tcp)"
}

check_health() {
  local body
  for _ in {1..20}; do
    if body=$(curl --fail --silent --max-time 2 "$url/health"); then
      printf '%s\n' "$body"
      return
    fi
    sleep .5
  done
  printf 'Health endpoint never became ready: %s\n' "$url" >&2
  docker ps -a >&2
  docker logs "$container_name" >&2 || true
  return 1
}

case "$1" in
  staging)
    image=$2
    flags=$(mktemp -d)
    chmod 755 "$flags"
    printf '{"offers":false}\n' > "$flags/features.json"
    start booking-stage "$image" staging info "$flags"
    check_health
    printf 'Image ID: '
    docker inspect --format '{{.Image}}' booking-stage
    printf 'Container before flag changes: '
    docker inspect --format '{{.Id}}' booking-stage
    docker exec booking-stage printenv APP_ENV LOG_LEVEL
    printf 'Runtime user: '
    docker exec booking-stage id
    printf 'Flag off: '
    test "$(curl -s -o /dev/null -w '%{http_code}' "$url/offers")" = 404
    curl -s -o /dev/null -w '%{http_code}\n' "$url/offers"
    printf '{"offers":true}\n' > "$flags/features.tmp"
    mv "$flags/features.tmp" "$flags/features.json"
    printf 'Flag on: '
    curl -fsS -D "$flags/headers" "$url/offers"
    request_id=$(awk 'tolower($1)=="x-request-id:"{gsub(/\r/,"",$2); print $2}' "$flags/headers")
    sleep .2
    docker logs booking-stage | grep -F "$request_id"
    curl -fsS "$url/metrics"
    printf '{"offers":false}\n' > "$flags/features.tmp"
    mv "$flags/features.tmp" "$flags/features.json"
    printf 'Flag off again: '
    test "$(curl -s -o /dev/null -w '%{http_code}' "$url/offers")" = 404
    curl -s -o /dev/null -w '%{http_code}\n' "$url/offers"
    printf 'Container after all flag changes: '
    docker inspect --format '{{.Id}}' booking-stage
    ;;
  production)
    image=$2
    baseline=${3:-}
    mode=${4:-promote}
    flags=$(mktemp -d)
    chmod 755 "$flags"
    if [[ "$mode" == rollback ]]; then
      test -n "$baseline"
      start booking-prod "$baseline" production error "$flags"
      check_health
      start booking-prod "$image" production error "$flags" 1
      for _ in {1..20}; do
        status=$(curl -s -o "$flags/health.json" -w '%{http_code}' "$url/health" || true)
        [[ "$status" == 503 ]] && break
        sleep .5
      done
      test "$status" = 503
      detected=$(date +%s%3N)
      printf 'Candidate health HTTP %s\n' "$status"
      cat "$flags/health.json"
      docker logs booking-prod
      start booking-prod "$baseline" production error "$flags"
      check_health
      restored=$(date +%s%3N)
      printf 'Detected unix ms: %s\nRestored unix ms: %s\nRecovery ms: %s\n' "$detected" "$restored" "$((restored - detected))"
    else
      start booking-prod "$image" production error "$flags"
      check_health
    fi
    docker exec booking-prod printenv APP_ENV LOG_LEVEL
    printf 'Deployed image ID: '
    docker inspect --format '{{.Image}}' booking-prod
    printf 'Deployed reference: '
    docker inspect --format '{{.Config.Image}}' booking-prod
    printf 'Deployment unix ms: %s\n' "$(date +%s%3N)"
    ;;
  *) exit 2 ;;
esac
