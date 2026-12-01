# Use your laptop as the event server

## Start on this Mac

The server remains stopped until explicitly started. It is not an automatic login item, background upload agent or scheduled job.

When you choose to start a local session, double-click **Start Laptop Server.command** in the repository folder. Alternatively:

```sh
npm run start:laptop
```

On first use after cloning, install dependencies and build first:

```sh
npm ci
npm run build
```

The launcher always binds to **127.0.0.1**. Other devices cannot connect directly. It deliberately ignores `HOST` overrides. The local preview and Compose port publishing also default to loopback.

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

## What isolated mode can and cannot do

Local-only mode lets the laptop operator take test photos, submit to Pending, approve/hide them and display the wall on this laptop or an attached screen. No other device can upload to this listener or read its wall.

Guests submitting from their own phones require a reachable, IT-approved app endpoint. A public wall that updates independently of the laptop requires an approved public service or storage location for approved photos. A folder on an inaccessible laptop cannot serve an internet wall. Neither feature can be achieved merely by turning on the laptop or moving files between local folders.

There is no background uploader, notification listener or deferred-upload queue. The client sends a photo only after an explicit Submit action. If it cannot reach the server, that submission fails and is not silently queued for later. When the server is stopped, it accepts no new photos. The current laptop-served camera page also cannot be freshly loaded from that stopped server.

If an IT-approved architecture is later chosen, it can keep guest-facing and display services separate from the laptop. For example, the laptop could explicitly pull from an approved inbox during an activated session, then publish only approved images to an approved wall store. That requires a real approved destination and access configuration; it is not implemented or enabled by this local-only setup.

No Cloudflare, alternate hosting/tunnel provider, router port-forward, firewall exception or automatic startup service is configured. Company compliance cannot be certified by the code: network/storage access and event-photo handling must be approved under your own organization's policies.

## Configuration and updates

`DATA_DIR` overrides the Desktop storage location. `PORT` overrides 8080. The laptop launcher remains loopback-only even if `HOST` is set. Set these in the shell/host environment; the Node launcher does not automatically load `.env` files.

Do not run two server processes against the same storage directory. To update:

1. Stop the laptop server.
2. Back up the event folder if appropriate.
3. Pull source changes, install dependencies if the lockfile changed, and rebuild.
4. Start the same launcher again. Existing photos and decisions remain.
