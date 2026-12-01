# Moments card design QA

final result: passed

Source: user-selected “06 · Stamped memory” portrait mockup, with the explicit change to left-align the main caption. The existing official DesignMYX SVG is used for the sticker.

Local visual evidence (not published; no attendee photos):
- Source: `~/.codex/generated_images/01a22bf7-57c7-7481-b59c-5d3e73844f45/exec-419d913d-2909-42f5-ba43-d274a96f20de.png`
- First comparison: `/tmp/designmyx-card-qa/comparison.png`
- Final normalized comparison: `/tmp/designmyx-card-qa/comparison-final.png`
- Long-caption state: `/tmp/designmyx-card-qa/long-caption.png`

The local, self-contained browser fixture imports the production card compositor and uses only the fictional generated reference portrait, official logo and bundled fonts. No server, camera or uploads were used. This verifies the changed card rendering; it is not a new end-to-end test of physical camera hardware.

## Comparison

Chrome capture: 1280 × 768 screenshot pixels, including browser chrome; the operating system controls capture scaling. CSS viewport size was not separately measured. Source is 1024 × 1536. The final comparison crops the source to its 860 × 1323 card and renders it beside the production 866 × 1322 card at equal CSS widths (490px maximum). Both use the same 780 × 1014 fictional portrait region. The crop is a QA fixture only; production retains the full native camera source dimensions.

Full-view and readable footer comparisons were inspected together in the same browser screenshot. Short caption: “Wow moment”; capture time: 1 December 2026, 6:12 PM device-local time.

## Findings and iterations

Initial P2: capture details were too small and the sticker sat too close to the bottom edge. Increased metadata type, adjusted its spacing and moved the signature row upward. Increased the main caption slightly to match the reference hierarchy. Rebuilt and captured the normalized final comparison; no actionable P0/P1/P2 differences remain.

- Typography: existing bold Booth Display matches the selected caption style; left alignment is the requested variation. Small, tracked gray sans serif metadata is legible and subordinate.
- Layout: slightly deeper off-white footer, left caption above separate metadata/sticker row. A long caption wraps and shrinks within its reserved area without touching the image or signature.
- Colors: warm white frame, near-black caption and sticker, quiet gray capture details; official multicolor logo retained.
- Image quality: native camera photo is copied 1:1 into export; no photo effects, crop, resampling or compression introduced. Official vector logo renders in a tilted black badge. The generated mockup's subtle paper texture and rounded outer corners are intentionally omitted from the lossless rectangular canvas export.
- Copy: guest caption, “TAKEN AT DESIGNMYX”, frozen actual capture date/time. Time remains stable across edits. Preview and PNG use the same renderer.

## Interaction and validation

Edited a multi-line-length caption in the browser fixture, checked its rendering, and downloaded the PNG; Chrome reported the download Done. Automated tests cover portrait/landscape native dimensions, caption/signature separation, timestamp stability, same preview/export content and existing camera/timer behavior. GitHub Pages artifact is checked for correct project-relative assets and exclusion of private runtime files.

## Follow-up polish

P3: physical paper texture is optional and would add an asset; the current clean white border preserves sharp digital output.
