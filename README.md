# LendLoop

**Borrow what you need. Lend what you don't.**

A neighbourhood tool-lending board built with Next.js (App Router), TypeScript,
Clerk, Convex and a self-hosted n8n.

- Anyone can see the names and categories of available tools.
- Signed-in neighbours list tools, request date ranges, approve or decline
  requests on their own tools and mark loans returned.
- Admins can remove any listing, see every loan and mark a Trusted Lender.
- n8n sends request notifications and daily overdue reminders. Each loan shows
  what the automation did.

Notifications are **mock deliveries**: they are written to the n8n log. Replace
one node to send real email, Slack or Discord messages.

## Screenshots

Taken with the [demo data](#demo-data).

| Public page | All tools |
|---|---|
| ![Public page listing three available tools with their categories](docs/public-page.png) | ![Signed-in tool list with availability badges](docs/tools-list.png) |

**Asking to borrow**

![Borrow form on the cordless drill with a date range filled in](docs/loan-request.png)

**The request notification workflow in n8n**

![n8n workflow: webhook, signature check, then send or reject](docs/n8n-workflow.png)

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>Next.js] -- sign in --> C[Clerk]
  B -- queries and mutations<br/>with Clerk JWT --> V[Convex]
  V -- "signed webhook: request created<br/>or status changed" --> N[n8n]
  N -- "daily: signed request<br/>for overdue loans" --> V
  N -- "signed, idempotent write-back" --> V
```

| Path | Contents |
|---|---|
| `convex/schema.ts`, `validators.ts` | Data model and allowed values |
| `convex/lib/` | Access helpers, date rules, HMAC signing, notification outbox |
| `convex/users.ts`, `tools.ts`, `loans.ts` | Functions the app calls |
| `convex/automation.ts`, `http.ts` | Delivery with retries, endpoints n8n calls |
| `src/` | Next.js pages and components |
| `n8n/` | The two workflows and the error workflow |
| `scripts/n8n-setup.sh`, `docker-compose.yml` | Local n8n |
| `tests/` | Vitest suites |

A borrow request and the resulting loan are one record:
`pending` → `approved` or `declined`, then `returned`. "Overdue" is derived from
the end date rather than stored.

## Local setup

You need Node 22.12 or newer, Docker with Compose v2, a Clerk application and
`openssl`. Ports 3000, 3210, 3211 and 5678 must be free.

```bash
git clone https://github.com/MohammedArmanKhan/lendloop.git
cd lendloop
```

### 1. Install and configure Clerk

```bash
npm install
cp .env.example .env.local
```

Create an application at <https://dashboard.clerk.com> and copy its publishable
and secret keys (**API keys** page) into `.env.local`. Without them every page
returns an error saying the Clerk keys are missing. Then, in the same
dashboard, create a JWT template from the **Convex** preset, keep the name
`convex`, and reduce its claims to what the app reads:

```json
{
  "aud": "convex",
  "name": "{{user.full_name}}",
  "email": "{{user.primary_email_address}}",
  "nickname": "{{user.username}}"
}
```

### 2. Start Convex and the app

```bash
npx convex dev
```

No Convex account is needed: at the first prompt choose **Start without an
account**, then answer yes to continue. The backend runs on your machine.

The first push then fails with `CLERK_JWT_ISSUER_DOMAIN ... was not set`. That is
expected. Leave it running and, in a second terminal, set the **Issuer** URL shown
on the Clerk JWT template page:

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-app.clerk.accounts.dev
npm run dev
```

Open <http://localhost:3000>.

### 3. Make the first admin

Sign in once, then find your user id and promote it. `setRole` is an internal
function, so no browser client can call it.

```bash
npx convex data users
npx convex run users:setRole '{"userId":"<id>","role":"admin"}'
```

### Demo data

With `npx convex dev` running:

```bash
npm run seed         # 2 demo members, 4 tools, 1 pending request, 1 overdue loan
npm run seed:reset   # removes exactly that again
```

Demo members have no email address and cannot sign in. All four tools show on the
public page except the one that is out on loan. The two loans are between demo
members, so you see them under **All loans** as an admin. To try a request
yourself, ask to borrow a demo tool.

`seed:reset` deletes the demo members, their tools and every loan involving them,
including requests you made on demo tools. It leaves everything else alone.

### 4. Start n8n

Keep `npx convex dev` running and use another terminal. Both sides need the same
random secret. This keeps it out of files and shell
history:

```bash
export LENDLOOP_WEBHOOK_SECRET=$(openssl rand -hex 32)
printf '%s' "$LENDLOOP_WEBHOOK_SECRET" | npx convex env set N8N_WEBHOOK_SECRET
npx convex env set N8N_WEBHOOK_URL http://127.0.0.1:5678/webhook/lendloop-request
./scripts/n8n-setup.sh
unset LENDLOOP_WEBHOOK_SECRET
```

The script starts n8n, stores the secret as an encrypted n8n credential, and
imports and publishes the three workflows. Then open <http://localhost:5678> and
create your n8n account. Re-running the script with a new secret (and setting it
in Convex) rotates it.

The Compose project is called `lendloop`, so two clones on one machine share the
same n8n data. To keep them apart, `export COMPOSE_PROJECT_NAME=another-name`
before running the script and any `docker compose` command.

**Linux with a firewall:** n8n runs in a container and calls Convex on your
machine on port 3211. With `ufw` active, allow it from Docker's address range:

```bash
sudo ufw allow from 172.16.0.0/12 to any port 3211 proto tcp
```

When you are finished, remove the rule with
`sudo ufw delete allow from 172.16.0.0/12 to any port 3211 proto tcp`.

**Cloud Convex:** set `LENDLOOP_CONVEX_SITE_URL` to your `.convex.site` URL
before running the script. The webhook URL must then be reachable from Convex.

### Trying the automations

```bash
# Request notifications appear here, on lines containing [lendloop].
docker compose logs -f n8n

# Run the daily reminder workflow now. Its [lendloop] lines are printed by this
# command, not in the log above. With the demo data there is one overdue loan.
docker compose exec -e N8N_RUNNERS_BROKER_PORT=5690 n8n \
  n8n execute --id=lendloopOverdue1
```

## Environment variables

| Name | Where | Secret | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` (written by `convex dev`) | no | Convex client URL |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` | no | Clerk in the browser |
| `CLERK_SECRET_KEY` | `.env.local` | **yes** | Clerk on the Next.js server |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex | no | Verifies Clerk tokens |
| `N8N_WEBHOOK_URL` | Convex | no | Where notifications are posted |
| `N8N_WEBHOOK_SECRET` | Convex | **yes** | HMAC key, both directions |
| `LENDLOOP_WEBHOOK_SECRET` | shell, only while running the setup script | **yes** | Same value, loaded into an n8n credential |
| `LENDLOOP_CONVEX_SITE_URL` | shell, optional | no | Convex HTTP URL as n8n sees it |

## Security and data minimisation

**Access control**

- Every query and mutation calls `requireUser` or `requireAdmin`, with two
  exceptions: the public tool list, which returns only id, name and category, and
  `users.store`, which creates the record from the verified token and takes no
  arguments.
- Roles live in Convex. No client can send one, and the only function that
  changes one is internal.
- Users change only their own listings, and decide or close only loans on their
  own tools. A missing loan and someone else's loan give the same error.
- Only the owner can mark a loan returned, so a borrower cannot silence
  reminders.
- Admins can remove listings and read all loans, but cannot edit a listing or
  approve a request for someone.
- Overlapping approved loans are rejected. The check and the write share one
  serializable mutation, so two simultaneous approvals cannot both succeed.

**Webhooks**

- HMAC-SHA256 over `timestamp.purpose.body`. `purpose` stops a message for one
  endpoint being replayed on another.
- Requests more than five minutes off are rejected, and comparisons are constant
  time.
- Write-backs are keyed `overdue:<loan>:<day>`, so retries never create a second
  record. The recipient is taken from the loan, not from the request.
- Notifications are recorded in the same transaction as the loan change, retried
  up to five times with growing delays, then marked failed. Failed n8n runs are
  reported by the error workflow.

**Personal data**

- Stored per user: name, email, role and the Trusted Lender flag.
- Email is never returned to other users. It goes only to n8n, as the delivery
  address, and is masked in the log.
- n8n does not keep successful executions. Failed ones are kept for seven days
  for debugging and do contain the message.
- Exported workflows refer to the credential by id. A test fails if a secret
  appears in them.

**Keep in mind**

- n8n can read environment variables inside workflows (needed for the Convex
  URL), so do not add secrets to the container's environment.
- Signatures authenticate messages but do not encrypt them. Use HTTPS outside
  your own machine.

## Tests

```bash
npm test          # Vitest
npm run lint
npm run typecheck
```

The tests run Convex functions in memory with `convex-test` and need no accounts
or network. They cover user against admin access, overlapping dates, HMAC
signing and verification, delivery retries, idempotent write-backs and secrets
in workflow files. GitHub Actions runs all three commands.

The n8n workflows themselves have no automated tests. They were checked by hand
against a local n8n 3.7.6: a delivery, a repeated delivery, stale and wrong
signatures, a reminder run twice, and a forced failure.

## Limitations

- **Notifications are mocks.** They are written to the n8n log; no email or
  message is sent.
- **A notification can stay at "being sent".** If the delivery action is
  interrupted, nothing sweeps for the stuck row or retries it.
- **A reminder can be sent twice.** If the write-back fails after sending, the
  next run sends it again.
- **"Overdue" uses the UTC date,** not the borrower's local date.
- **Lists stop at 200 rows.** There is no pagination.
- **You cannot cancel your own request.** Only the owner can approve or decline it.
- **Not tested with a second real account.** Two-person flows were checked with
  automated tests and, in the browser, a test member created in the database.
- **The n8n workflows have no automated tests.** They were checked by hand; see
  [Tests](#tests).

## What I would change for production

- **Secret rotation:** accept a current and a previous HMAC key so rotation has
  no gap, and keep keys in a secrets manager.
- **Rate limits:** on requests, listings and the HTTP endpoints.
- **Queue instead of direct webhook:** a durable queue with a dead-letter list
  and a sweeper for stuck deliveries.
- **Monitoring:** alerts for failed or old pending deliveries and for error
  workflow runs, not only log lines.
- **Backups:** scheduled exports of Convex data and the n8n database, with its
  encryption key stored separately, and restore drills.
- **CI:** add a production build, dependency scanning, secret scanning and an
  end-to-end browser test.
- **n8n queue mode:** Postgres, Redis and separate workers, behind TLS, with the
  editor not publicly reachable.
- **Audit log:** an append-only record of role changes, removals and loan
  decisions.
