# Run Ustaad

[Project home](../../README.md) · [Architecture](../ustaad-architecture.md) · [Deployment notes](../../deploy/instabox/README.md)

## Guest preview

Use Git, Node.js 24 and npm. From a clean checkout the browser app can open Topic 1 without a Python environment, an account or a paid API key.

```bash
git clone https://github.com/vtrsharvin-sj/Ustaad.git
cd Ustaad/frontend
npm ci
npx vite
```

Open the local URL Vite prints, normally [localhost:5173](http://localhost:5173/). Choose a language or skip setup. Check that the first topic shows an Uno beside the tutor. Keep the same browser and origin to keep seeing your guest data. A different port or browser profile uses separate storage.

## Optional local API

The development server proxies `/api` to `127.0.0.1:8001`. Open another terminal at the repository root. Use Python 3.11 or newer.

**Windows PowerShell**

```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe run_velxio.py
```

**macOS or Linux**

```bash
cd backend
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python run_velxio.py
```

For live tutor features, create `backend/.env` using [the example](../../backend/.env.example) and set `SARVAM_API_KEY` there. Restart the API after changes. Open [the health route](http://127.0.0.1:8001/api/ustaad/health). A configured key alone does not guarantee provider credit or availability.

For local Arduino compilation, install Arduino CLI on the backend host and ensure that `arduino-cli version` works in its terminal. Install the matching cores as needed.

```bash
arduino-cli core update-index
arduino-cli core install arduino:avr
arduino-cli core install esp32:esp32
```

Use the simulator first. Browser upload to a physical board needs a supported browser with Web Serial, HTTPS or localhost, a USB data connection and a port selection by the learner.

## Accounts and deployment

| Setting | Scope | Purpose |
| --- | --- | --- |
| `VITE_API_BASE` | Frontend | Explicit backend base ending in `/api`. Leave unset for the local proxy. |
| `VITE_CLERK_PUBLISHABLE_KEY` | Frontend | Enables Clerk. Guest preview works without it. |
| `CLERK_ISSUER`, `CLERK_AUTHORIZED_PARTIES` | Deployment API | Match the Clerk instance and permitted app origins. |
| `SARVAM_API_KEY` | Backend only | Enables online tutor, voice, translation, scoring and semantic search. |

The [deployment API](../../deploy/instabox/app/main.py) includes the [account service](../../deploy/instabox/app/accounts.py). The local Velxio backend does not provide that account service. To test sync, point a separate development Clerk instance and `VITE_API_BASE` at a matching test deployment. Use `frontend/.env.development.local` for local overrides. Never put secrets in a `VITE_` variable.

### Static builds

Use `npx vite build` in `frontend/` to check the frontend bundle. For Ustaad’s specific GitHub Pages layout, the following commands also build the starter sketches and copy route entry points.

```bash
npm run prepare:pages
npm run build:pages
```

The preparation step needs Arduino CLI and the AVR core. It creates `.pages-data/starters.json`, which is generated locally. Publish only the contents of `frontend/dist/`. A Pages build does not run the Python service. Before deploying a fork, review [the Pages script](../../frontend/scripts/build-pages.mjs) for the custom domain, root path and analytics, and replace the public service settings in `.env.pages` and `.env.production` with your own.

## Troubleshooting

| Symptom | First check |
| --- | --- |
| A tutor or compile request fails locally | Check the API on port 8001 and the Vite proxy. Reading and wiring still work without that API. |
| There is no sign-in control | Check the Clerk publishable key for the active Vite mode and restart Vite. |
| A topic is locked | Open its module and finish the preceding topic or assessment. XP alone does not unlock a module. |
| A save appears missing | Check the browser profile, origin and signed-in account before importing a backup. |
| Pages build cannot find the starter file | Run `npm run prepare:pages` from `frontend/` with the AVR toolchain available. |

[Testing and contributions](../../CONTRIBUTING.md)
