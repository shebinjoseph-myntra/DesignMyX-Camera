# Portable deployment and automatic updates

Start with the concise [hosting handoff](../HOSTING.md). The camera, moderation UI, wall and file-storage backend are already connected in the normal Node build.

## What the hosting team needs

Connect `shebinjoseph-myntra/DesignMyX-Camera`, branch **`main`**, to a Docker-capable web-service host. The same repository also supports ordinary Node hosting:

| Setting | Value |
| --- | --- |
| Runtime | Dockerfile in repository root, or Node 24 LTS |
| Install/build without Docker | `npm ci && npm run build` |
| Start without Docker | `npm start` |
| Bind address | Local `npm start` defaults to `127.0.0.1`; an IT-approved external deployment must deliberately set `HOST=0.0.0.0` (the container sets this internally) |
| Application port | `PORT`, default `8080`; bind all paths to this service |
| Health check | `GET /api/health` |
| Persistent mount | `/data` |
| `DATA_DIR` | `/data`, or the host's actual persistent mount path |
| `MODERATOR_KEY` | Set through the host's secrets UI; at least 12 characters, or omit to generate one in the persistent directory |
| `MAX_PHOTOS` | `2000` by default, including pending and hidden photos |
| Instances | **1**; disk records and moderator sessions are local to this instance |
| Auto-deploy | On changes to `main`, preferably only after CI passes |
| Public URL | HTTPS domain root, with frontend/API/photos under the same origin |

The provider and public domain are intentionally not hardcoded. This repository setup does not create a hosting account or deploy a paid service. After the hosting team connects it once, normal pushes can update the running site automatically.

## Storage and moderator access

Keep the data mount outside the Git checkout and outside `dist`. Preserve it across rebuilds, releases and rollbacks. For roughly 200 attendees, budget at least 2 GB for worst-case 8 MB originals, thumbnails and operational headroom; provision additional space for repeated submissions, growth and backups.

The Docker image runs as user `node` (UID 1000). The mounted directory must be writable by that user. With the supplied Compose file, a named volume is managed automatically.

If no `MODERATOR_KEY` is configured, retrieve the generated code from `DATA_DIR/.moderator-key` using the host's console. With Compose:

```sh
docker compose exec booth cat /data/.moderator-key
```

Set production secrets through the hosting platform. Do not put them in Git, Docker build arguments, a Dockerfile, frontend `VITE_` variables or a build artifact. The moderator code is checked only by the server. A server restart signs moderators out; the persistent code and photo decisions remain.

## HTTPS and routing

Route **all** paths to the Node service, including `/camera`, `/wall`, `/moderate`, `/api/*`, `/photos/*` and static assets. Allow request bodies of at least 12 MB. Forward the HTTPS scheme as `X-Forwarded-Proto: https` when TLS terminates at a reverse proxy. This marks moderator session cookies Secure. Allow the site's camera for itself.

Phone camera access requires HTTPS. `localhost` works for desktop checks; plain HTTP on a phone's LAN-IP URL will not work. Do not use GitHub Pages or an equivalent static-only deployment for this backend-backed wall.

The AR camera downloads MediaPipe runtime/model files from jsDelivr and Google Storage. Allow these requests on event Wi-Fi. Run a real-phone check on the final domain before printing the QR.

## One-time host connection

1. Import this GitHub repository into the chosen host as a web service.
2. Select `main`, configure Docker or the Node commands above, and mount persistent storage.
3. Set runtime environment variables and add the HTTPS domain.
4. Enable automatic deployment when `main` changes. Prefer a setting that waits for the **CI** workflow to pass.
5. Deploy once; verify `/api/health`, camera permission/capture, submission, moderation approval and wall updates on separate devices.
6. Make the event QR point to the final domain's `/` URL. Keep `/moderate` for event-team members.

Some hosts need a deployment hook or a provider-specific workflow instead of native Git integration. Add that after a provider is chosen, using a GitHub Actions secret for the hook/token. Do not commit a hook URL that contains a secret. The current CI validates builds; it does **not** pretend to deploy to an unconfigured host.

## Future updates

**Local edit → commit → push to `main` → CI → host redeploys.** GitHub web edits use the same flow. Pull GitHub changes into this local checkout before editing again.

If dependencies change, update `package.json` and `package-lock.json` together and use `npm ci` on clean builds. Keep `dist`, `node_modules` and runtime data out of commits.

For a manual Docker host, the hosting team can update its checkout and recreate the application without removing the volume:

```sh
git pull --ff-only
# Compose builds the new source and replaces the service, preserving its named data volume. Its port is published only on 127.0.0.1 by default.
docker compose up --build -d
```

On a failed release, redeploy the previous successful source commit/image while retaining the data volume. Do not roll back by replacing or deleting attendee data. Back up the persistent directory before a data-format migration.

## First moderation rollout

When upgrading from the unmoderated edition, existing photos become pending. Moderators must approve them explicitly. Hidden photos can be restored; a guest's own withdrawal permanently removes that submission. Retain or remove event data according to the team's agreed retention policy.
