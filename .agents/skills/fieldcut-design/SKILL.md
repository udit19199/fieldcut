---
name: fieldcut-design
description: Udit's design direction for Fieldcut - minimal, media-first, monochrome plus one accent, one idea per screen, in-place states. Use before building, restyling or reviewing any Fieldcut page or component.
---

# Fieldcut design direction

Rules distilled from Udit's reviews. Each rule is strict; the why lets you extend it to cases not listed.

## Minimal
- One idea per page, one state per screen. Never stack two states (idle and armed, empty and filled) or several panels in one view; give each its own page.
- Minimal means fewer elements, not smaller ones. Remove whole blocks before shrinking them.
- Generous negative space. When a page feels full, cut content, not padding.
- Trust the flow: no step or phase indicators, captions or assistant replies that narrate what the media already shows.
- Marketing chrome (nav, hero) uses plain text links, not boxed buttons: grey Docs and Sign in, white Sign up. No accent button floating over hero art.
- Why: a packed page hides the one thing he came for and feels stressful to use.

## Media first
- The UI reads as a video product: video, poster and frame surfaces carry each screen, and copy is a word or two.
- Delete metadata lines, repeated labels and terminal chrome that carry no action. Monospace only for real labels or data, never body copy.
- Legends: section headings, field labels, status words and watch or activity meta use the `legend` utility (Geist Mono 10px/12px, 500, uppercase, 0.08em, muted). Body, buttons, nav and prompts stay sans. No panel numbers or numbered catalogue.
- Media and text fields sit in recessed wells (`well`: `inset 0 1px 2px rgb(0 0 0 / .6)`, line-soft ring); controls stand above the surface as keys.
- Illustrations replace words: explain a concept with a minimal monochrome motif, not a sentence.
- Why: he called a text-heavy screen "just text"; the media is what makes it feel like the product.

## Artifacts read alone
- No labels that repeat what the artifact shows: no V01/V02, no phase captions, no numbered tabs like [1][2][3].
- Merge related blocks into one artifact (a player showing the variations in context) instead of two separate blocks.
- Why: index labels and numbered tabs read like a dense internal codebase, not a consumer product.

## Colour
- Monochrome base with exactly ONE accent, used sparingly: primary action, active state, one data emphasis. The accent is Higgsfield's green (`#d1fe17`, sampled from higgsfield.ai) - never amber, never an invented lime.
- Never introduce other colourful elements into the monochrome UI. Surface stays `#000` with the existing greys: no paper palette, no red, amber, green or blue.
- Status is an LED (`Led`, 5px dot) plus a legend word, never colour alone: live or running is the accent with a `steps(2)` 1s blink (no blink under reduced motion); ready, done or exported is steady white; waiting or offline is faint grey; failed is a steady white dot with a 1px ring plus the word FAILED. The accent appears only on Live.
- Accent exceptions, each deliberate: the lime `:focus-visible` ring (keyboard focus must be unmistakable), the lime underline on the active editor tab (active state), and the lime "Add fal.ai key" chip in the composer (the single blocker before a first generation). While the Export tab is open, the context-bar Export drops to a secondary key so only one lime primary shows.
- Why: stray colour in a black-and-white UI looks like a mistake; the single accent makes the important thing obvious.

## Motion
- Keys: buttons, chips, toggles and segmented controls use `key` (raised: inset highlight .06, a darker lower lip, drop shadow, background one step above the surface). Pressed or latched (`data-checked`, `data-pressed`, `aria-expanded`) moves `translateY(1px)`, drops the lip and shadow, and the highlight falls to .03. Primary lime keeps the same geometry. Ghost buttons use `travel` (the 1px press only). Cards and media keep `press`. Keys stay raised on card surfaces too. Segmented items use a 3px radius, concentric with the 6px track and its 3px padding.
- Two curves: `--ease-out` cubic-bezier(0.23,1,0.32,1) for every response; `--ease-detent` cubic-bezier(0.45,0,0.15,1) for latches (key travel, toggle, segmented control, tab indicator). No springs, no ease-in.
- Animate only transform, opacity and filter. Popovers scale from their trigger (`pop`, 150ms in, 120ms out); dialogs stay centred. New takes use `take` (opacity, scale .96, 4px, blur 2px, 240ms, 50ms stagger). Watch rows arriving live use `arrive` (180ms, 6px); library cards use `first-paint` (200ms, 6px, 40ms stagger, first six). Nothing already on screen at load animates. Keyboard actions and hover get no motion. Reduced motion drops every transform (press travel included; latched keys keep only the shadow change) and keeps opacity and colour at 120ms.
- Why: Udit picked the dark translation of Shu Ding's Spec 01 on 10 Dec 2026: tactile keys, mono legends, LED status dots and detent motion, kept dark with one accent.

## Shell
- One 48px top nav. No sidebar, no About page, no search or command palette.

## Scale
- One consistent scale for nav items, tabs, headings, buttons, chips and media frames. Audit all of them, not only the one you changed.
- It must feel like a consumer product, not a dense internal tool.

## Landing page
- Never a hero that is a headline plus a text box: it reads like a newsletter sign-up. The first screen shows the product working.
- Dark mode only. Flat illustration, no gradients, no real photos, no laptop or phone mock-ups, no framed column lines.
- Radii follow the landing, app-wide: 4px tags and chips, 6px controls, 8px media and inputs, 10px panels, 16px the window; tight padding. The landing wins where this skill disagrees with it.
- Story: generate several options, pick one, then iterate by asking in words with the editor window there too. Edits shown must be real editor tools (trim, speed, zoom, grade, text, fade, aspect).
- Examples are what people really make with AI (social posts, explainers), positioned for exploring ideas; never promise features that do not exist yet.
- Motion follows the scroll, not autoplay; nothing pre-filled that sits idle waiting.
- Why: he rejected each of these in the Dec 2026 landing reviews.

## Working with his feedback
- An approved artifact - a mockup file or screenshot he signed off - is the spec: port it faithfully (layout, type, spacing, copy) and pin its path in the brief. Never re-derive, restructure or "improve" an approved design.
- Once a screen is approved, keep its structure. Apply only the requested design-language change, and check `git diff` before reworking a page.
- A pinned detail applies everywhere and to every subagent: paste his words into the brief and require the subagent to read this skill.
- Edge cases (empty, error, no key, loading, ranking unavailable) are handled in place, inline and only when relevant. No new screens, tabs or permanent chrome for them.
- One clear primary action per screen, quiet states, an obvious next step for a first-time user.
- Nav and footer links name real destinations (Docs, GitHub). Drop vague anchors like "Loop" or "Control".
- No sales or control line ("bring your own fal.ai key"). Frame control differently or leave it out.
- Interactive controls come from ui-sdk.dev (`@ui-sdk/react`), not custom code.
