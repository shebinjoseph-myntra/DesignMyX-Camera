# Backend integration contract

The normal Node build already implements this contract. These notes are for a team replacing file storage or integrating an approved backend. Keep frontend/API/photo paths on the same origin. Do not put moderator credentials in frontend environment variables.

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Returns `{ok:true}` |
| `POST /api/attendees` | Guest | Submit `{id, token, name, image, thumbnail}`; server sets `pending` |
| `GET /api/attendees` | Public | Returns `{photos, settings}` with **approved photos only** |
| `DELETE /api/attendees/:id` | Owner bearer token | Withdraw own submission |
| `POST /api/moderator/session` | Access code | Sign in with `{key}`; sets HttpOnly session cookie |
| `GET /api/moderator/session` | Moderator cookie | Check session |
| `DELETE /api/moderator/session` | Current session | Sign out |
| `GET /api/moderator/attendees` | Moderator cookie | All queues: `{photos, counts, settings}` |
| `PATCH /api/moderator/attendees/:id` | Moderator cookie | Body `{status:"pending"\|"approved"\|"hidden"}` |
| `PATCH /api/moderator/settings` | Moderator cookie | Save the complete wall settings object |
| `GET /api/moderator/photos/:id` | Moderator cookie | Private original; `?size=thumb` for thumbnail |
| `GET /photos/:id.jpg` or `.png` | Public only while approved | Original; `.thumb.jpg`/`.thumb.png` for thumbnail |

## Submission

`id` and `token` are client-generated UUIDs. Retry with the same ID/token for an idempotent response. A conflicting token returns 409. `name` is the finished caption truncated to 60 characters, or a neutral label. `image` is the finished Polaroid as a JPEG/PNG data URL (maximum 8 MB decoded), and optional `thumbnail` is a data URL (maximum 512 KB). The frontend creates a 360px-wide thumbnail independently of the full-resolution original.

A new submission returns HTTP 201 with `{id,status:"pending",token}`. A successful retry returns HTTP 200 with the stored status. Ignore any client-supplied approval status. Never expose the token/token hash to public or moderator listings. Error responses use `{message:"Readable explanation"}` and an appropriate non-2xx status.

## Responses and settings

Public photos have `{id,name,createdAt,approvedAt,url,fullUrl}`. Moderator photos have `{id,name,createdAt,status,url,fullUrl}` with private authenticated image URLs. Timestamps are Unix milliseconds. Counts have `{pending,approved,hidden}`.

Settings have `{layout,photosPerPage,rotationSeconds,showNames,showCount,showRibbons}`. Allowed layouts are `myx`/`gallery`, group sizes 24/36/48, rotation intervals 10/15/20/30 seconds and booleans for the remaining properties. The wall and moderator queue poll every five seconds.

## Preserve these guarantees

- Authorize every moderator operation and every private image request on the server.
- Filter public listings **and image delivery** by current approval state. A hidden or pending file must not remain accessible through a static storage URL.
- Reject cross-site mutations, validate image/body limits and names, rate-limit sign-in and retain secure HttpOnly session handling.
- Store photos, decisions and settings durably. Multiple instances require shared storage, sessions and coordinated updates; the supplied disk backend intentionally uses one instance.
- Keep moderation-only credentials, owner tokens, storage metadata and attendee data out of source/build artifacts.

See `server/test/wall.test.mjs` for executable integration checks against these guarantees. The current implementation uses in-memory moderator sessions and durable folder-based photo decisions.
