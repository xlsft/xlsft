# CV transport and release

The app warms both homepages, legal documents, projects, images and CV files on startup.
The image also supports a one-shot page check before replacing the running app.
Run the following in the production Compose directory with `REVISION` set to
the full Git SHA of the image build. The temporary worker needs only the existing
data volume. It uses no production credentials and publishes no ports.

```sh
(
  set -eu
  : "${REVISION:?Set the image build revision}"
  image=$(docker compose config --images | grep '^ghcr.io/xlsft/xlsft:')
  data=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/.data"}}{{.Name}}{{end}}{{end}}' "$(docker compose ps -q app)")
  test -n "$data"
  docker compose pull app
  candidate=$(docker image inspect "$image" --format '{{.Id}}')
  test "$(docker image inspect "$candidate" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}')" = "$REVISION"
  docker run --rm --cpus=1 --memory=640m --label traefik.enable=false \
    --mount "type=volume,src=$data,dst=/app/.data" "$candidate" warmup.mjs
  test "$(docker image inspect "$image" --format '{{.Id}}')" = "$candidate"
  docker compose up -d --no-deps --pull never --wait --wait-timeout 90 app
  test "$(docker inspect -f '{{.Image}}' "$(docker compose ps -q app)")" = "$candidate"
)
```

The check fails on invalid HTML, an empty or unexpected sitemap, a cache miss on the
second request, or a 90-second timeout. Failure leaves the live app running.
Compose recreation can briefly interrupt requests.

The CV compression middleware prefers Brotli. TLS resumption is handled by the shared Traefik instance. Check it with a TLS 1.3 client capable of reusing a session ticket on a second connection. Keep session material out of logs.

## HTTP/3 maintenance

The example is a fragment for the shared static configuration. It is never loaded by the CV container. The current host-network proxy binds TCP 443 directly. Enabling HTTP/3 also binds UDP 443 for all TLS routers on this entry point.

1. Coordinate a maintenance window for the shared proxy. Record current health checks, save the static configuration and confirm that UDP 443 is free and allowed through the host and provider firewalls.
2. Merge only the http3 setting from the example into the existing websecure entry. Preserve certificates, providers and other routes. Validate the candidate in isolation with the deployed Traefik version.
3. Restart the proxy in the approved window. Verify existing services, HTTP redirects, TLS, HTTP/2 and the HTTP/3 advertisement. Use an external HTTP/3 client with fallback disabled to verify a real QUIC response.
4. If any existing checks fail or UDP is unavailable, restore the saved static configuration and restart the proxy. Recheck all affected services.
