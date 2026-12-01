# Use your laptop as the event server

## Start on this Mac

Double-click **Start Laptop Server.command** in the repository folder. Alternatively:

```sh
npm run start:laptop
```

On first use after cloning, install dependencies and build first:

```sh
npm ci
npm run build
```

The Mac launcher prevents idle sleep while the server process is running. Keep the laptop plugged in, the lid open, the network connected, and the server/Terminal window open. Closing the lid or stopping the server can still interrupt service. Press Ctrl+C in the server terminal to stop.

## Your Desktop folders

By default the laptop launcher uses:

```text
Desktop/DesignMYX Photos/
  Pending/
    Attendee name - unique-id/
      photo.jpg
      thumbnail.jpg
      details.json
  Approved/
  Hidden/
  .moderator-key
  wall-settings.json
```

Files can also be PNG. Each attendee gets a folder so their photo, thumbnail and name/details move together. `details.json` is private server data; it includes the withdrawal-token hash and should not be shared with guests.

- Guest submits a photo → it is saved in **Pending**.
- Moderator approves → the entire attendee folder moves into **Approved**.
- Moderator removes/hides a photo → the folder moves into **Hidden**.
- Moderator restores to review → it moves back into **Pending**.
- Guest withdraws → the active submission is removed.

The wall serves only approved folders and refreshes every 5 seconds. Pending and hidden photos are available only to signed-in moderators. Use the moderation app to move submissions while the server is running. Direct Finder moves are picked up only after restarting the server; loose photos without a submission folder/details file are not imported.

The local moderator access code is in the hidden `.moderator-key` file inside the Desktop event folder. First launch copies existing booth photos, settings and the code from the old local `data` folder only when the Desktop event folder does not already exist. The old data is retained as a backup. An older flat photo layout is upgraded automatically; its originals are retained in `.legacy-backup` inside the selected storage directory. Incomplete interrupted uploads are never shown on the wall and may remain under hidden `.incoming` for recovery.

Your active event data is **outside the Git checkout**, so pushing code does not upload attendee photos or the moderator code. Back up the Desktop folder separately if needed. Backups can retain old copies after withdrawal; manage them according to your event's retention needs.

## Open the apps

- Guest camera on this laptop: http://localhost:8080/
- Moderation: http://localhost:8080/moderate
- Event wall: http://localhost:8080/wall

## Guests' phones still need an HTTPS address

Starting the server does not automatically publish it to the internet. Phones cannot use your laptop's `localhost` URL. Use a company-approved reachable HTTPS address/reverse proxy for this laptop, and route the complete app through it. Cloudflare is not used or required.

Serving the whole app from that one HTTPS address is the simplest arrangement: no separate GitHub Pages/backend connection is required. Public photo storage remains on this laptop, not GitHub or a cloud drive. Some event Wi-Fi networks block device-to-device access, so verify the actual network before distributing a QR code. HTTP on a LAN IP does not enable phone camera access.

No tunnel, router port-forward, firewall exception, automatic login item or public hosting was installed by this laptop-storage change. The server is available while you keep it running; its photos and approvals persist after it stops.

## Configuration and updates

`DATA_DIR` overrides the Desktop storage location. `PORT` overrides 8080. Set these in the shell/host environment; the Node launcher does not automatically load `.env` files.

Do not run two server processes against the same storage directory. To update:

1. Stop the laptop server.
2. Back up the event folder if appropriate.
3. Pull source changes, install dependencies if the lockfile changed, and rebuild.
4. Start the same launcher again. Existing photos and decisions remain.
