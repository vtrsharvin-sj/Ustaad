# Ustaad deployment and capacity

GitHub Pages serves the static interface. Set frontend/.env.pages to the public HTTPS API base and a production Clerk publishable key. Configure the corresponding CLERK_ISSUER and CLERK_AUTHORIZED_PARTIES on the API. Configure SARVAM_API_KEY only in the private .secrets/env file (directory mode 700, file mode 600). Install requirements.txt into .venv and start with sh start.sh. Publish port 8765 with instabox-port publish 8765.

Build the AVR image with docker build -t ustaad-avr:1 . The ESP32 job also needs the read-only toolchain and compiler script mounted at the paths in app/main.py. The browser handles USB transfer. Run python check_accounts.py in the deployment environment for an isolated synthetic SQLite check.

## Current limits

One API process holds the rate counters, catalog cache and compiler lock. USTAAD_AI_PER_HOUR defaults to 60 shared requests. USTAAD_AVR_PER_HOUR defaults to 20 and USTAAD_ESP_PER_HOUR to 6. Only one compile can run at a time. A busy response includes Retry-After and does not spend a compile slot. Confirm provider quotas, cost and CPU capacity before raising limits. Multiple processes would multiply these budgets and bypass mutual exclusion.

The SQLite file defaults to data/accounts.sqlite3. Keep this on persistent storage. Back up with the SQLite backup API to separate durable storage and rehearse restore on a clean host. During a rollback preserve the current database and environment. Restore the previous app directory, restart the service and check /api/ustaad/health plus a signed-in read.

## Before a large launch

1. Measure active sessions, request mix and snapshot sizes. At 10,000 continuously visible signed-in tabs, the one-minute refresh alone averages about 167 requests per second, excluding edits and focus events.
2. Move account state to a managed transactional database with revision checks, backups and connection pooling. Move large project payloads to durable object storage. Preserve per-account isolation during migration.
3. Run stateless API replicas behind a load balancer with shared rate limits. Use a bounded queue for isolated compiler workers, per-user quotas, job timeouts and cancellation. Keep the existing sandbox isolation.
4. Track request latency, 429s, 5xx, provider costs, queue depth, stalled saves and revision conflicts. Use staging with synthetic accounts, provider doubles and isolated compilers. Ramp toward measured peak and twice peak. Exercise mixed reads, saves, conflicting edits, intermittent clients and worker restarts. Require zero lost updates and check latency and error budgets before rollout.
5. Verify production Clerk sign-in and guest transfer across two devices. Perform physical Uno and ESP32 uploads before opening hardware support broadly.
