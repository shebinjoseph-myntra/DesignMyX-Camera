# Moments experience verification

Current pass scope: first-fold action visibility on the review screen. Physical motion, installed social-app destinations and backend connectivity are not certified by this layout check.

final result: passed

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


## Verified first-fold correction

2026-12-02 follow-up: native Chrome became usable in a new dedicated test tab. Existing captured-photo tabs were left intact. The production component was rendered with the actual `.spb` / `.smv5` wrapper and shared camera/stage styles, in a local fictional-photo fixture. Its initial review state was seeded in the fixture only; no seeded state or test photo is included in the public app.

Evidence: `/tmp/designmyx-card-qa/review-568-fixed.png` (390 × 568 CSS viewport) and `/tmp/designmyx-card-qa/review-480-fixed.png` (360 × 480 CSS viewport), both captured at 1280 × 768 including browser chrome and displayed beside the selected reference. The source image is 1024 × 1536; comparison images are scaled for review, not used as app UI. At both sizes the complete Instagram/X/download/Discard row is visibly inside the first fold. Also clicked Add in the Pages-mode fixture: the honest disconnected-wall status appeared, the photo shrank further, and the footer remained fully visible with no scrolling. No upload occurred. The keyboard and physical gyroscope remain device-specific checks, outside this layout correction.

The earlier sizing failure is corrected structurally: the modal portals to the viewport, the footer is a separate non-shrinking sibling, and the photo's row uses `minmax(0,1fr)` rather than subtracting guessed heights from an expanding flow. Typography, left alignment, primary Add / tertiary actions, pale backgrounds, sharp native photo framing, and the requested copy were inspected in the combined screenshots. The invitation thumbnail is intentionally smaller in the compact layout. No actionable P0/P1/P2 finding remains for first-fold action visibility at these tested sizes.

First-fold layout verification: passed. This does not retroactively certify physical-device motion, native social-app destinations or the still-disconnected backend. The earlier overall workflow verification limits remain recorded above.
