# Moments experience verification

final result: blocked

Selected visual target: generated review mockup `exec-aa52f25f-6474-49dc-ade0-4460e28737e9.png`, plus the approved writing/review transition in `exec-eb59a436-b6a4-44fc-8b0c-40111ad8691c.png`. Subsequent requested behavior: supplied React Bits HoloCard effect, driven by device pitch/roll.

Local evidence: `/tmp/designmyx-card-qa/review-first.png`; comparison fixture `/tmp/designmyx-card-qa/review-comparison-v5.html`, with the actual production component in a 390 × 650 CSS pixel iframe beside the reference. Captures are 1280 × 768 including browser chrome. Assets and fonts are inlined for this local fixture only. The photo is fictional generated artwork. No attendee image is used or published.

First pass: caption editor and review were browser-rendered; title, borderless placeholder, native canvas, square corners, caption, sticker and HoloCard were visible. Found a P2 short-viewport issue: large review photo pushed actions below the viewport. Added viewport-dependent review sizing while preserving native export pixels. Caption editing has separate keyboard-height sizing.

Reverification currently blocked: native Chrome controls stopped reliably refreshing local file pages, and the in-app browser is unavailable. A subsequent local capture was blank. No claim is made that the revised layout has passed final visual QA yet. The deployed HTTPS app was loaded in Safari and its camera controls were browser-rendered. Chrome continued to show a blank document through automation, including unrelated plain local comparison markup; Safari’s local file picker was not operable through automation. The supplied user screenshot independently shows the actual inline-caption review and HoloCard render. Final post-sizing comparison remains unverified. No local server or tunnel was started.

Required fidelity surfaces: existing Booth Display for captions and existing app sans-serif typography; compact photo / invitation / action layout; near-black plum with pale pink invitation Add; original vector icons; generated fictional wall preview; requested short copy and no optional badge/approval footnote. Long captions, portrait/landscape native pixels and timestamp stability have automated coverage. Final spacing and controls need a fresh browser capture.

48 automated tests pass, including sensor calibration, landscape rotation, bounds and invalid sensor readings; explicit motion permission/denial; native file sharing support and actual file payload; native resolution JPG/PNG export; all prior camera, countdown and moderation checks. Production and Pages builds and Pages artifact checks pass.

Deployed source and asset hashes were verified over HTTPS, and GitHub CI / Pages deployment succeeded for the implementation. A final CSS cleanup left-aligns invitation/share copy and removes trailing whitespace.

Remaining device checks: physical phone gyroscope and software keyboard behavior; installed Instagram/X share-sheet destinations. Pages wall submissions remain disconnected and the UI explicitly reports this on Add, never a false success.


## Follow-up: review control CSS correction

User screenshot revealed the inherited `.spb button` reset (specificity 0,1,1) overrode the original single-class review controls (0,1,0), removing backgrounds and padding. Invitation/share/discard rules are now scoped under `.moment-editor` (at least 0,2,0), above that reset regardless of CSS loading order. Wall title/description and share label explicitly align left; Add has the filled pale-pink primary treatment; social/download tiles have subtle backgrounds; Discard has horizontal padding. The corrected fixture must include the actual `.spb` wrapper and shared camera stylesheet when rechecked. The format selector and Enable motion control are removed; moment downloads always encode full-resolution JPEG at 0.95. A required sensor permission request is tied to Done writing, never to an automatic effect. Build and automated tests verify source integrity; final visual/device checks remain as noted above.
