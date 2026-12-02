# Hosting handoff

Deploy the **whole repository** as one Node service. The guest camera, moderator dashboard, event wall and backend are already wired together. Configure the host and persistent storage; no additional backend implementation is required for this single-instance edition.

## Three screens, one website

| Screen | Hosted URL | Source |
| --- | --- | --- |
| Guest camera | `/` or `/camera` | `src/slotmachinev5/SlotMachineV5.jsx` |
| Photo/caption review and Add | Inside the camera flow | `src/slotmachinev5/MemoryPreview.jsx` |
| Moderator dashboard | `/moderate` | `src/Moderation.jsx` |
| Public event wall | `/wall` | `src/EventWall.jsx`, `src/CollageWall.jsx` |
| Backend / persistent storage | `/api/*`, `/photos/*` | `server/index.mjs`, `server/photo-store.mjs` |
| Shared frontend API client | Same-origin requests | `src/lib/attendeeWall.js` |

The screens share the frontend entry point and build. They are routes, rather than separate HTML files to host individually. Keep moderation behind its server-checked access code; knowing its URL does not authorize photo access or approval.

## Approval flow

1. The guest takes a photo, writes a caption and selects **Done writing**.
2. Only selecting **Add** submits the finished JPEG and caption. Download, sharing and Discard do not submit a photo.
3. The server saves it under `DATA_DIR/Pending`. It appears in the signed-in moderator queue and is excluded from public photo URLs and the wall API.
4. A moderator selects **Approve**. The complete submission folder moves to `Approved` and becomes available to the public wall.
5. The wall polls every five seconds. Removing an approved photo moves it to `Hidden` and removes it from subsequent public responses. An image already loaded on another device cannot be remotely erased from that device.

The submitted caption is the wall label; there is no additional name form. Editing locks after successful submission. Pending and hidden originals/thumbnails require a moderator session. Decisions and settings survive restarts; moderator sessions require sign-in again after a restart.

## Clone and configure

Use Node 24 LTS. From the repository root:

```sh
git clone https://github.com/shebinjoseph-myntra/DesignMyX-Camera.git
cd DesignMyX-Camera
npm ci
cp .env.example .env
```

Edit `.env` before starting:

| Setting | Configure |
| --- | --- |
| `DATA_DIR` | An absolute path on the host's persistent disk, outside the checkout and web assets |
| `MODERATOR_KEY` | A private event-team code, at least 12 characters; blank generates `DATA_DIR/.moderator-key` |
| `HOST` | `127.0.0.1` locally; deliberately set `0.0.0.0` for an approved external service/container |
| `PORT` | The service port, default `8080` |
| `MAX_PHOTOS` | Total submissions including pending/hidden, default `2000` |

Then:

```sh
npm run check
npm start
```

`npm start` reads `.env` when present. Host environment variables take precedence. Keep `.env` private; it is excluded from Git and Docker builds. On a managed host, use its runtime configuration and secret settings instead.

The portable Docker alternative is `docker compose up --build -d`; its named volume persists photos at `/data`. Compose binds to loopback by default. Set a chosen moderator code through the shell/host environment or `.env`; otherwise retrieve the generated code with `docker compose exec booth cat /data/.moderator-key`. See [deployment details](docs/DEPLOYMENT.md).

## Host requirements

- One running Node instance, HTTPS and a writable persistent disk. Do not use ephemeral disk or multiple replicas for this file-storage edition.
- Route the frontend, `/camera`, `/wall`, `/moderate`, `/api/*` and `/photos/*` to this same service/domain. No frontend API key, CORS setup or separate backend URL is needed.
- Set `X-Forwarded-Proto: https` at the trusted HTTPS reverse proxy for secure moderator cookies. Allow request bodies of at least 12 MB. Originals are limited to 8 MB and thumbnails to 512 KB; an oversized submission returns an error without reducing the guest's download quality.
- Mount only the built frontend as public assets. Keep the data directory private, back it up and retain it across deploys.
- Enable repository-based redeployment from `main` after CI succeeds. Backend-host deployment must be connected by the hosting team; the GitHub Pages workflow only publishes the static preview.

No laptop listener, tunnel or external storage service is activated by cloning, building or visiting the site. `npm start` or the container must be explicitly started on the chosen host.

## Before sharing the event QR

1. Check `/api/health` returns `{"ok":true}` and open all three screens on the final HTTPS domain.
2. On a phone, capture a photo, finish its caption and select Add. Confirm the success message says it was submitted for approval.
3. Verify the submission is pending in `/moderate` and absent from `/wall` on another device.
4. Approve it. Check the exact finished card appears on the wall within five seconds. Hide it and check it disappears on the next refresh.
5. Restart the host. Confirm decisions persist, the moderator must sign in again, and existing photos remain. Test another phone submission after a redeploy.

Automated tests cover approval gating, protected pending/hidden images, persistence, retries and rotation across 200 submissions. Final HTTPS/device and concurrent-upload checks depend on the selected host.

## GitHub Pages preview versus full hosting

The existing Pages link stays available for camera capture, captioning, download/share and the labelled sample wall. It cannot run this Node backend. Its Add action explains that submissions are disconnected; it never silently queues or uploads them elsewhere. Its moderation URL shows a setup notice.

For the connected event, use the normal **`npm run build`** and **`npm start`**, or the Dockerfile. Do not deploy `pages-dist/` as the connected application. No UI rewiring is needed when switching to the full Node build.

If the hosting team replaces the supplied backend with a database/object-storage service, preserve the [API contract](docs/API.md) and keep approval checks on the server.
