# Romantika Design System 1.0 — The Art of Together

Status: documentation baseline; no visual changes authorized by this document. Source reviewed at 92f4c9cd7bc1dc58da99ad7a9842e8e27e4cb989. Application version 0.10.2+patch.7 is unchanged. This is the project-specific master, not an automatic generator output. Existing approved implementations and release gates take precedence over generic advice. The companion REFINEMENTS.md contains proposals, not instructions to implement.

## Identity
Romantic luxury meets trustworthy fintech. Tagline: A future we build together. Preserve existing logo, Parisienne signature, Cormorant Garamond italic 500 display and Plus Jakarta Sans UI (400/500/600/700 as loaded in index.html). Use financial numbers in UI font with tabular numerals, not decorative script. Use the existing gradient on the signature and meaningful hero surfaces, not every card. Keep the Liquid Bubble Dock and Gentle Landing scrim. No replacement logo, icons or fonts proposed.

## Current token contract
Source: src/styles/tokens.css (approved v0.2), src/styles/base.css, index.html, appearance/appearance.ts. Values below are a snapshot of current implementation; CSS is the executable source of truth.

| Brand token | Hex |
|---|---|
| --brand-maroon | #650000 |
| --brand-plum | #4A0D3A |
| --brand-purple | #5B2A86 |
| --brand-midnight | #1F0B16 |
| --brand-rose | #C9A6B2 |
| --brand-lavender | #D8C7E8 |
| --brand-pearl | #F8F3F7 |

--gradient-brand: linear-gradient(135deg,var(--brand-maroon),var(--brand-plum),var(--brand-purple)).

| Semantic token | Pearl/light | Midnight/dark |
|---|---|---|
| --bg | #F8F3F7 | #1F0B16 |
| --surface | #FFFFFF | #301C2B |
| --surface-soft | #F0E7EE | #3A2535 |
| --text | #1F0B16 | #F8F3F7 |
| --text-muted | #705C6D | #C9A6B2 |
| --border | #E5D9E3 | #51384A |
| --control-border | #805C73 | #A78B9C |
| --accent | #650000 | #D8C7E8 |
| --accent-secondary | #5B2A86 | #C9A6B2 |
| --focus | #5B2A86 | #D8C7E8 |
| --success | #23714E | #A5D8B8 |
| --warning | #825000 | #F3C784 |
| --danger | #A04935 | #F1B7C0 |
| --shadow | 0 8px 32px #1F0B160A | 0 8px 32px #00000026 |

--on-brand #F8F3F7 and --on-brand-muted #D8C7E8 unchanged. System appearance follows OS; explicit Pearl/Midnight overrides; current theme preference is device-local. Do not assume text contrast on transparent surfaces or gradients from the token table alone.

| Scale | Existing values |
|---|---|
| --text-xs/sm/base/lg/title/display | .75/.875/1/1.25/1.75/2.25rem |
| --space-1/2/3/4/5/6/8/12 | 4/8/12/16/20/24/32/48px |
| --radius-sm/md/lg/xl/pill | 8/12/16/24/999px |
| --tap-min | 44px |
| --duration-fast/normal/slow | 150/240/320ms |
| --ease-standard | cubic-bezier(.2,.8,.2,1) |

Body base 1rem/1.5. Retain responsive clamp headings and existing exceptions; prefer semantic tokens for new work. 44x44 CSS px touch target is Romantika's mobile design target (not a claim that all existing controls meet it). Keep compact labels whole; allow wrap and large text; never truncate essential financial values. Use Lucide outline icons, semantic names, decorative icons hidden from AT. Proposed icon-size tiers 16/20/24px and optical strokes ~1.5–2 are guidance for future review, not a token change.

## Layout and motion
Mobile shell flows vertically; 5 fixed dock destinations, 1024px desktop sidebar breakpoint. At 768px sheets switch from bottom-sheet style to desktop-like entrance; desktop uses responsive grid and safe-area gutters. Keep existing page widths; Home/Finance mobile stage max 760px and fund max 560px, desktop widths vary by feature. Do not enforce a new uniform card grid.
Existing motion exceptions: dock deformation 420ms, sheet enter 260ms/exit 200ms with 280ms fallback, content arrival 300/340ms. Prefer opacity/transform over layout shifts; cancellable animations and reduced motion. Animation must never delay state, disclosure or authorization.
Use safe-area insets, 100dvh with fallback, keyboard-aware dock clearance, no clipped focused content. Test portrait and landscape, 320/375/390/430/768/1024/1440 CSS px; widths are test targets, not new breakpoints.

## Skill workflow
Read pinned skill SKILL.md + references/quick-reference.md (especially priorities 1–3) and pro-rules.md for mobile-style controls, adapting native units to web CSS. Phase A verified read-only Python UX, React and design-system searches. This phase uses the installed reference guidance and source audit; no new generator output is persisted or represented as executed. For new directions run the isolated read-only design-system search; for specific issues use domain UX then React stack where relevant. Validate relevance; retry once on no match, disclose fallback. Keep product-approved brand over any generic generated theme. Do not run --persist or --force on the canonical master.
