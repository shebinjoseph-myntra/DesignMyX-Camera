# V5 floating camera + moderated designMYX identity wall

This repository contains the application source. Clone it for development or deployment. It contains the standalone V5 camera, build configuration, shared photo backend, moderator dashboard and Docker configuration.

## Guest flow

1. Scan your event QR pointing to the final HTTPS domain root.
2. Start the floating V5 camera, allow camera access, then tap its yellow shutter again.
3. Write a caption on the Polaroid, then choose **Done writing**. Download/share if desired, or explicitly select **Add** in the attendee-wall invitation. The finished photo and caption are submitted together.
4. The photo enters **Awaiting approval**. It is not publicly visible until an event moderator approves it.
5. **Discard** closes the result. Closing after a successful submission does not withdraw it; the moderator can hide it. Closing without Add sends nothing. The backend also provides an owner-token withdrawal endpoint for integrations; the current moments UI does not expose it.

Only submitted photos are uploaded. Photos from guests who only download or finish stay on their own device.

## URLs

- `/` (or `/camera`) — guest camera. Make your printed event QR point here.
- `/wall` — event display; follows settings saved by moderators. Its only visible control is fullscreen; configuration stays in moderation.
- `/wall?layout=myx` — centre-logo layout override for this screen.
- `/wall?layout=gallery` — photo-grid layout override for this screen.
- `/moderate` — protected event-team moderation and wall settings.
- `/?admin=1` — the original V5 visual controls for this browser only. This is unrelated to moderation authentication.
- `/api/health` — health check.

## Moderator access

Set `MODERATOR_KEY` in the hosting environment to a shared event-team access code of at least 12 characters. If omitted, the server generates a random code in **`DATA_DIR/.moderator-key`** on first start. Read that file locally and provide its code to your moderators. The code is never included in Git or returned by the public API.

Open `/moderate` and sign in with that code. A moderator session lasts up to 12 hours; a server restart invalidates sessions, and moderators can sign in again. Sign out ends the current session. The dashboard is shared by everyone with the event-team code; the public wall URL alone does not grant moderation access.

Dashboard controls:

- **Awaiting approval** — review incoming photos and approve or hide each one.
- **On the wall** — see approved photos and remove any from the public display.
- **Hidden** — restore a photo to review or approve it again. Hiding/removing from the wall is reversible and retains the stored photo.
- **All submissions** — search by name and browse 24 thumbnails per dashboard page.
- **Wall settings** — choose the default layout, 24/36/48 photos per centre-layout group, a 10/15/20/30-second rotation, and whether to show names, photo counts and animated ribbons.

The wall reads settings and approved photos every 5 seconds. Pending and hidden photo originals and thumbnails are accessible only to signed-in moderators, including when someone knows their file URL. Approved photos remain public while approved. Guest withdrawal deletes their own active stored photo and thumbnail. Moderation now physically moves each complete attendee folder between `Pending`, `Approved` and `Hidden` within `DATA_DIR`. Existing flat records migrate automatically, retaining migration backups in `.legacy-backup`. See [laptop-server setup](LAPTOP-SERVER.md) for the Desktop workflow.

Existing photos from the earlier, unmoderated edition are retained but moved to Awaiting approval on first start. No photos are automatically approved during migration. Runtime data is excluded from Git and container build contexts. Back up the persistent data directory before a deployment or migration.

## Layout for approximately 200 attendees

The default MYX-centre view shows **36 approved Polaroids per group**, scattered around a smaller central logo. The cards hold still in a balanced arrangement with a smaller central logo. Groups change every **10 seconds** using a plain one-second dissolve, without zoom, floating or staggered motion. With 200 approved photos this is six groups, or about one minute for a complete cycle. All approved photos participate; this is not a latest-photos-only feed.

Choose 24 photos for a less crowded display or 48 for a denser display. The gallery view shows at most 24 photos per group. New submissions generate 360-pixel-wide wall thumbnails so the screen does not need to load every full-resolution image. Only the active group and its briefly dissolving predecessor are mounted; the next group's thumbnails are prefetched. Older photos without thumbnails fall back to their originals.

The original project ribbons are preserved. Ribbons bend on 11–15-second loops while their lettering travels along them. Device reduced-motion preferences stop decorative movement. Mobile screens use a scrollable two-column arrangement for readability.

## Node hosting

Use Node 24 LTS, or Node >=22.12, and deploy at the root of the domain.

```sh
npm ci
npm run build
npm test
DATA_DIR=/absolute/path/to/persistent/attendee-data PORT=8080 npm start
```

Set `MODERATOR_KEY` in the host environment if you want to choose the code; otherwise retrieve the generated code from the persistent data directory after startup.

On Windows PowerShell, after installation/build/test:

```powershell
$env:DATA_DIR="C:\persistent\attendee-data"
$env:PORT="8080"
npm start
```

Build output is intentionally excluded from Git. Run `npm ci` and `npm run build`, or let the supplied Dockerfile build it. Rebuild after source changes.

**Guest phones require HTTPS.** Put the service behind an HTTPS reverse proxy, route all paths to port 8080, allow request bodies of at least 12 MB and camera access for the site itself. The frontend, API, thumbnails and photo URLs use the same public origin. Plain HTTP on a LAN IP will not enable the mobile camera. Forward the public scheme as `X-Forwarded-Proto: https` so moderator cookies are marked Secure behind the proxy.

**Run the backend with persistent storage.** A static-only upload of `dist/` does not support moderation or the shared wall. Run one Node instance and mount `DATA_DIR` on a persistent disk. This file-based edition does not support independent replicas or ephemeral/serverless filesystems. Multiple instances require shared database/object storage and shared sessions.

## Docker hosting

```sh
docker compose up --build -d
```

Compose preserves submissions, wall settings and the generated access code in the `attendee-photos` volume. Put the app behind HTTPS. Retrieve an automatically generated access code with:

```sh
docker compose exec booth cat /data/.moderator-key
```

Alternatively export `MODERATOR_KEY` before starting Compose. The image runs as an unprivileged Node user. Keep the named volume across deployments; deleting it removes the event data.

## Configuration and operations

- `PORT`: defaults to 8080.
- `DATA_DIR`: defaults to the package's `data` directory. Keep this outside the public frontend directory.
- `MAX_PHOTOS`: defaults to 2000 total submissions, including pending and hidden photos.
- `MODERATOR_KEY`: optional shared moderator code; at least 12 characters.
- `npm start` loads `.env` if present; host environment variables take precedence. Copy `.env.example` to `.env` and configure it. Direct `node server/index.mjs` and Docker read their runtime environment; Compose also supports environment substitution.
- Each original is limited to 8 MB; each thumbnail to 512 KB. Provision storage for your guest count and keep backups of `DATA_DIR`.
- Default title/date and floating camera placement are in `src/slotmachinev5/SlotMachineV5.jsx`. The preserved V5 caption date is 26 November 2026; set your event date before the final build.
- New Polaroids use bundled Archivo event lettering. Previously saved images retain their original caption artwork.
- Photo result UI: `src/slotmachinev5/MemoryPreview.jsx`. Wall layout/rotation: `src/EventWall.jsx`, `src/CollageWall.jsx`, `src/wallLayout.js`. Moderation: `src/Moderation.jsx` and `server/index.mjs`.
- Photos do not expire automatically. After the event, archive or clean up data according to the team's retention needs.
- The AR engine downloads runtime/models from jsDelivr and Google Storage. Guest networks need access to these services. Identity-wall fonts, event logo and artwork are bundled; optional additional fonts load without blocking the page.
- Brand source: https://leadershipcircle.myntra.com/, the designMYX event site open in the browser when designmyx.in was unreachable. Asset provenance and font licenses are bundled under `public/brand` and `public/fonts`.

## Development and verification

Run `npm start` for the backend on 8080. In a second terminal run `npm run dev` for the frontend on 5175 with API/photo proxy. Rebuild before using the production URL to review frontend changes.

Production build passed. Integration tests exercise 200 submissions, approval gating, protection of pending/hidden originals and thumbnails, invalid credentials, moderation decisions across restarts, settings persistence, owner withdrawal, idempotent uploads, capacity limits and legacy migration. Layout tests verify that every one of 200 approved photos appears exactly once per complete rotation at each density and has a valid position.

Desktop review used a separate disposable 200-entry preview for the moderation dashboard and denser wall. Those fixtures and credentials are excluded from the handoff; actual local photos remain in the real moderation queue. This verifies the workflow and roster size, not 200 simultaneous phone uploads. Validate final HTTPS camera capture and any expected upload burst on your hosting setup before the event.
