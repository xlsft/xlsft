# Assistant requests

The CV server stores each contact request in `cv.requests` before sending email
and updating the private Flow board. A visitor can add details to the same
request. A SHA-256 fingerprint of the chat session identifies the card.
The browser keeps its own chat session ID. The fingerprint and Flow credentials remain on the server.

## Deployment

One PostgreSQL service hosts two databases. The app and Clarity use
`clarity`. Flow uses the `flow` database with its own non-superuser login.
Back up both databases and preserve the `flow-session` volume.

For a fresh installation set separate hex values for `POSTGRES_PASSWORD` and
`FLOW_POSTGRES_PASSWORD` in `.env` using `openssl rand -hex 32`. PostgreSQL
runs `config/flow/database.sql` on an empty volume. On an existing cluster,
provision the database and restore any previous Flow data before starting
the Flow services. Changing the environment alone does not rotate passwords.

```sh
docker compose up -d --wait flow
docker compose exec flow /flow migrate status
```

Flow 0.1.2 or newer is required. Only the app needs to reach `http://flow:8080/graphql`. The
`flow-session` service runs `config/flow/session.sh` to apply
`config/flow/requests.yaml` and uses the Flow CLI to issue
a board-scoped session every 12 hours. The app reads this file from a
read-only volume. The assistant has view/create/edit permissions only.

On initial startup the same container creates an issuer for the clarity
service with delegation restricted to operator. Preserve issuer.json in
the flow-session volume with the database backup. Rotate this key in place
with Flow keys rotate to preserve the identity namespace. Replacing the
issuer with a different key ID creates different identities.

Nuxt checks the Clarity session and admin/root role on every board request.
The first request exchanges the verified Clarity ID and username for a
15-minute operator session through GraphQL. Only the ID determines identity.
Flow applies the default operator grant on creation. Subsequent logins cannot
restore revoked grants. Operators can view and move cards. No key reaches
the browser. The server caches each personal client for up to 14 minutes.

The first sync includes earlier requests. Only rows whose `flow_updates`
is null or lower than `updates` need delivery. A background task retries
every 30 seconds. Replays preserve the workflow stage and do not resend
email. During an outage intake continues. The board fails closed until Flow can verify permissions.

## Moving an existing board to the shared database

1. Back up both PostgreSQL databases, the current Compose file and the
   `flow-session` volume. Keep the archives private. Check that the destination
   has no existing `flow` database or role. Check other logins before revoking
   public access to `clarity`.
2. Rehearse a custom-format dump and restore under the limited `flow` role.
   Compare schema, rows, sequence state and card stages. Verify the old
   session can read the restored board.
3. Stop only `flow` and `flow-session` and confirm there are no other writers.
   Take a final dump. Provision the destination role and empty database using
   the SQL in `config/flow/database.sql` and the existing Flow password.
   Skip role creation if the rehearsal already created that role on this cluster.
   Restore with `pg_restore --single-transaction --no-owner -U flow -d flow`.
   Compare the copy again before starting either service.
4. Switch Compose files and run
   `docker compose up -d --no-deps --pull never --wait flow-session flow`.
   This avoids restarting the main database during cutover. Confirm migration
   status, the issuer, board contents and pending request count. Retire the
   previous container only after verification. Keep its data volume.

If verification fails before cutover, restart with the old Compose file and
volume. After new writes, first stop the writers and transfer the latest state
back to an empty destination before switching back.

## Local integration test

Run from the repository root with an isolated Flow database. The test writes
synthetic cards. It never needs access to production.

```sh
export POSTGRES_PASSWORD=$(openssl rand -hex 32)
export FLOW_POSTGRES_PASSWORD=$(openssl rand -hex 32)
tmp=$(mktemp -d)
printf 'services:\n  flow:\n    ports: ["127.0.0.1:58831:8080"]\n' > "$tmp/local.yaml"
flow_test_compose() { docker compose --env-file deploy/.env.example -p cv-flow-test -f deploy/docker-compose.yaml -f "$tmp/local.yaml" "$@"; }
flow_test_compose up -d --wait flow
flow_test_compose cp flow-session:/run/flow/session.json "$tmp/session.json"
flow_test_compose cp flow-session:/run/flow/issuer.json "$tmp/issuer.json"
TEST_FLOW_SESSION="$tmp/session.json" pnpm test test/requestFlow.test.ts
flow_test_compose down -v
rm "$tmp/issuer.json" "$tmp/session.json" "$tmp/local.yaml"
rmdir "$tmp"
```

To use this stack with Nuxt before cleanup, configure `NUXT_DATABASE_URL`,
`NUXT_FLOW_ENDPOINT=http://127.0.0.1:58831/graphql` and `NUXT_FLOW_SESSION`
with the full path of the copied file. Run `pnpm db:up` and `pnpm dev`.
Copy the file again when the session expires.

## Requests board

The four columns show the records visible to the signed-in operator.
Drag a card to Processing, then to Accepted or Rejected. Drop above or
below another card to choose the position. The stage actions and up/down
buttons support keyboard and touch. Flow checks the transition and record
version on every move. A conflict refreshes the board without replaying
the decision. The board refreshes every 30 seconds while visible and idle.
Search covers names, contact details and messages across all stages.
