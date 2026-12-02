# DesignMyX Camera

A floating mobile camera for capturing moments, writing a personal caption and downloading a Polaroid. The repository also includes the separate event-wall/backend tools. The current guest flow is write on the Polaroid, finish the caption, then review, download/share or discard.

## Hosting team: start here

**The complete camera → pending moderation → approved wall application is included.** No new backend needs to be written for a single-instance deployment. Clone the whole repository and follow **[HOSTING.md](HOSTING.md)** for configuration, the three entry URLs, storage and a pre-event acceptance check. The existing GitHub Pages site is the separate frontend-only preview.

## Live frontend preview on GitHub Pages

- Camera: https://shebinjoseph-myntra.github.io/DesignMyX-Camera/
- Sample wall: https://shebinjoseph-myntra.github.io/DesignMyX-Camera/?view=wall

This public Pages edition supports camera capture, editable personal captions and full-resolution photo download, plus both wall layouts using labelled vector sample cards. It does not upload photos, connect to the laptop, access Drive, provide moderation or share real submissions across devices. Existing attendee photos and access codes are not included. The Node backend remains available separately when explicitly started locally.

Pushes to `main` automatically rebuild and publish this frontend through the **Deploy GitHub Pages** workflow. `npm run build:pages` builds this edition to ignored `pages-dist/`; `npm run build` still builds the separate Node-backed edition to `dist/`. Query-based wall URLs work without a server route or GitHub Pages SPA redirect.

## Floating MYX wall

The wall uses the original animated project ribbons around a smaller central logo and a balanced arrangement of Polaroids. Its only visible control is fullscreen. By default, 36 approved photos are shown per group and groups change every 10 seconds with a plain one-second dissolve: no zoom, floating or staggered entrances. The next group’s thumbnails are prefetched; the last partial group retains the same card sizes and positions. The Pages preview cycles through 216 labelled sample cards; it contains no attendee photographs. Layout, density and timing can still be configured in the protected moderation dashboard on a Node host. Existing saved timing settings remain in force until changed there.

## Moments camera

- Choose **No delay**, 1, 2, 3, 4, 5 or 10 seconds in the top-right timer or the machine selector.
- Use the top-right camera icon to switch front/back cameras. A missing rear camera restores the working front camera. Front preview/export are mirrored; rear preview/export are not.
- After capture, the Polaroid feeds through the slot and lifts forward before the caption editor opens. Type a thought or your name; the Polaroid preview and download use the same display font and words. The left-aligned caption sits above a small capture date/time (in the capturing device’s local time zone) and a tilted official DesignMYX logo sticker in the white footer. The capture time stays fixed while editing. Downloads always use full-resolution high-quality JPG (quality 0.95); there is no format selector. Discard returns to the camera.
- The review includes the attendee-wall invitation. On GitHub Pages, Add explains that submissions are not connected and never reports a false success. In a separately hosted Node edition it explicitly submits the finished card for moderation. AR is optional and defaults off in this moments version; enable it in operator settings if needed.

Countdowns use an absolute deadline, so delayed callbacks do not add seconds. The shutter captures the native frame immediately. A brief freeze and the original slot-feed / paper-lift animation run before editing (about 3 seconds total after capture; shortened for reduced motion). The moving paper uses a display-only copy capped at 900px wide. There is no photo encoding or font/brand loading wait on this animation path; the native original stays available for editing and export. A share-ready high-quality JPG is prepared after Done writing and reused for download. Camera compositing pauses once the native frame is captured; the 3D scene continues through printing, then pauses while the editor is open.

## Lightweight ribbon preview trial

The default live preview reuses the rendered ribbon layers at 15 fps and masks those layers behind the person, avoiding a second read of the camera video. Camera frames and person tracking keep their previous independent schedules. Native model resolution is independent of this live-only optimization. Saved photos use the same visible ribbon layers and camera framing.

For an immediate comparison, open `?ar=classic` on the camera URL. This bypasses both trial optimizations and uses the previous live ribbon path. Neither mode changes saved camera preferences. Tracking still must initialize; the camera starts first and remains usable if effects are unavailable.

The pre-trial source is preserved at tag **`stable-before-lightweight-ar-e471482`** (commit `e471482`). For a full restoration from a clean working tree, restore that complete snapshot and redeploy through Pages:

```sh
git restore --source=stable-before-lightweight-ar-e471482 --staged --worktree -- .
git commit -m "Restore saved pre-trial camera version"
git push origin main
```

The trial reduces scheduled ribbon redraws from 30 to 15 per second; this is a reduction in ribbon work, not a claim that the whole app runs twice as fast. Real phone performance and hair/hand edges still need device testing.

## Saved-photo quality and matching framing

The browser is asked for its highest available camera-stream resolution with camera-side crop/scaling disabled where supported. Device capability maxima are used for negotiation; the app does not impose a fixed capture aspect or export-size cap. Camera permission and browser/driver capabilities still determine the actual source mode.

The entire camera frame is fitted inside the pod and uses the same mirror and aspect in the frozen result. If the device frame and pod have different proportions, unused space surrounds the live image. Capture reads the same camera stream and freezes the ribbon artwork and foreground mask already displayed. It does not take a separate `ImageCapture` exposure, rerun tracking or change the ribbon projection at the shutter.

The photo is placed into its Polaroid border at exactly one source pixel per output pixel, with no recrop, rescale or photo filter. Borders adapt around the source dimensions. Downloads always use high-quality JPG (quality 0.95), preserving the complete output dimensions and adding the caption, timestamp and event sticker outside the photograph. JPG applies lossy compression, so it preserves resolution but is not pixel-identical; size and visible differences depend on the photo and browser encoder. No size target or resolution reduction is applied. Only the live display/tracking copies are smaller for responsiveness; their reduced resolution is never used for the photograph itself. This preserves the highest stream detail exposed by the browser; it does not promise the proprietary processing or still-sensor modes of a native camera app.

## Run locally

Use **Node 24 LTS**. From this repository's root:

```sh
npm ci
npm run setup:git
cp .env.example .env
# Configure .env for your machine or host.
npm run build
npm start
```

- Camera: http://localhost:8080/ (also `/camera`)
- Event screen: http://localhost:8080/wall
- Moderation: http://localhost:8080/moderate

On first start, a random moderator access code is saved in `data/.moderator-key`. Open that file locally to sign in. Runtime photos, access codes, `.env` files and generated builds are ignored by Git. On a host, use a persistent `DATA_DIR` and set the moderator code through the host's secret settings if desired.

For frontend development, keep `npm start` running for the API and run `npm run dev` in a second terminal; use http://localhost:5175/.

## Run the event from your laptop

The app does not start automatically. When you choose to start a local session, double-click **Start Laptop Server.command** on a Mac, or run `npm run start:laptop`. The laptop launcher binds strictly to `127.0.0.1`; other devices cannot connect directly, and it ignores any `HOST` override. Photos are stored in **Desktop/DesignMYX Photos/Pending**, **Approved** and **Hidden**, with one folder per attendee. Moderation physically moves those folders. Existing local photos and the access code are imported on first launch, keeping the previous data as a backup.

[Laptop setup and network requirements](docs/LAPTOP-SERVER.md). Guest uploads and a public wall are not available in this isolated mode. Those require a separately approved network/storage design from your IT team. No tunnel or external hosting connection is configured.

## Host it

This app requires **a Node service, HTTPS, and a persistent disk**. Static hosting alone is insufficient. Use one application instance; the supplied Dockerfile and Compose configuration are portable across container-capable hosts.

```sh
docker compose up --build -d
```

Connect the hosting service to **this repository's `main` branch**, enable deployment after successful checks, and mount its persistent disk at `/data`. Subsequent pushes to `main` can then redeploy the website automatically. The hosting provider/domain has not been selected or connected by this repository setup.

See **[the deployment guide](docs/DEPLOYMENT.md)** for the exact hosting contract and update process. See [operations](docs/OPERATIONS.md) for moderation, wall configuration, camera requirements and event-day details.

## Make and publish changes

Work in this Git checkout rather than making another copy of the app.

```sh
git pull --ff-only
# Edit files, then validate:
npm run check
# Stage only the intended source changes:
git add src public server README.md docs
# Include any other configuration files you intentionally edited.
git diff --cached --stat
git commit -m "Describe the change"
git push origin main
```

After editing on GitHub, run `git pull --ff-only` here before making new local changes. If Git reports a conflict, resolve it without force-pushing. Your host must have auto-deploy enabled for a push to update the public website.

The pre-commit guard is enabled by `npm run setup:git`; GitHub Actions also checks for common accidental credential leaks, tests moderation with 200 submissions, builds the frontend and smoke-tests the Docker image. It does not contain deployment credentials.

## Main files

| Change | Location |
| --- | --- |
| Camera defaults, title/date and floating placement | `src/slotmachinev5/SlotMachineV5.jsx` |
| Photo result and submission UI | `src/slotmachinev5/MemoryPreview.jsx` |
| Polaroid caption | `src/slotmachine/shared/polaroidCaption.js` |
| Wall composition and rotation | `src/EventWall.jsx`, `src/CollageWall.jsx`, `src/wallLayout.js` |
| Wall/result styling | `src/event.css` |
| Moderator UI | `src/Moderation.jsx`, `src/moderation.css` |
| Shared API and persistence | `server/index.mjs` |

The moments card uses the actual capture date/time, rather than a preset event date. The separate legacy wall print template retains its configured event date. Brand assets and font licenses are documented in [third-party notices](NOTICE.md).

## Polaroid editor and review

The caption field is borderless and lives directly on the white Polaroid footer. It receives focus on opening; the browser controls whether its software keyboard opens automatically. The faint placeholder is an editing hint and is never included in downloads. Done writing (or Enter) opens review, and Edit caption returns to writing. Viewport sizing keeps controls usable with the keyboard. The review is portalled outside the transformed camera stage and sized to the smaller of the safe viewport and visual viewport. Sharing and Discard occupy a reserved footer; a grid allocates the heading, wall invitation and bounded status message first, then the photo scales into the remaining row. All share/discard buttons retain 44px touch areas. At narrow widths the decorative wall thumbnail hides to preserve readable copy. Only the on-screen card scales; exported photo dimensions do not change.

The supplied HoloCard effect runs only in review. Phone pitch/roll controls its tilt/light with a neutral holding position and bounded motion; there is no idle drift. When a browser requires motion permission, it is requested once from the Done writing tap; there is no separate Enable motion control. If permission is declined, the photo remains usable without sensor motion. Desktop pointer interaction remains supported. Reduced motion disables movement, hidden/offscreen views pause, and the unmodified canvas remains visible if WebGL cannot render. Rendering is capped at 30 draws per second and a 900px longest display edge. Downloads, shares and wall submissions use the clean native-resolution compositor, without the holographic screen effect.

Instagram and X buttons open the device's native file-sharing sheet when available; websites cannot choose the destination app or guarantee it is installed/listed. The guest chooses the destination and confirms posting. Unsupported browsers show download-and-attach guidance, and cancellations are not presented as errors. No social login or background posting is used.

The attendee-wall Add action is available only after Done writing, separate from downloading and social sharing. Pages still has no upload backend. In the Node edition, the final composed JPG is submitted pending moderator approval, using the guest caption as its wall label (or a neutral label for an empty caption); retries reuse a submission ID. Once sent, editing is locked to avoid implying an already-submitted card changed. No laptop service or tunnel is started by the web UI.

Rollback snapshot before this editor: tag `stable-before-inline-polaroid-adad927`. Restore that source as a new commit if needed; do not force-push deployment history.
