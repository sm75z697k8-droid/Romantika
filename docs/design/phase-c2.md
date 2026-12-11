# C2 — Every Detail Matters

Scope: verified CSS-only fixes in existing wedding fund, savings confirmation and contribution presentation. No new design tokens, dependencies, component behavior, ledger calculations, authentication, data migrations, notification activation or production records. App version remains unchanged. The Liquid Bubble Dock source is unchanged.

## Baseline
GitHub Actions run 48685742961, baseline commit d932cc9eda208057c32e24068e696632a1582b47, intentionally failed new browser audit. Synthetic partner name had scrollWidth 416px against clientWidth 77px at a 280px card width. Native reset checkbox label measured 26px high in that case; info control shrank below 44px in enlarged Malay text. Extreme aggregate balance and progress overflowed fixed slots; some enlarged contribution values/labels exceeded their slots and masked/revealed heights diverged. These are measured fixture defects, not production account observations.

## Changes
- Protect info button width and native wrapping checkbox label hit area (44 CSS px project target).
- Wrap names without truncation; shared contribution grid rows preserve alignment. Slightly raise secondary contribution labels to .75rem.
- Maintain readable balance text with a lower font floor and wrap extreme strings; reserve width-relative slots for progress and amounts. At narrow text-relative widths, stack the two stats within a fixed reserve. No sensitive values are retained to determine hidden geometry.
- Tighten Home-only internal gaps to preserve the earlier compact height limit. Preserve Savings overview layout, controls, colors and masks.
- Existing UI/UX Pro Max isolated search test now checks long token wrapping, touch targets, readable font size and React form labels. Use the results as guidance; current component contracts and measured tests take precedence.

## Test coverage
The new Chromium audit renders actual fund cards, contributions and dock markup, plus an AccountManager-shaped row and native checkbox label fixture. Five component widths (280/335/350/390/560px), 100%/200% root text size, two themes, English/Malay, ordinary and maximum safe-integer aggregate synthetic balances, both privacy states: 160 combinations. Individual account amount remains within the ledger's cap. The aggregate stress case is a valid arithmetic boundary, not a realistic financial forecast. Check text bounds, overflow, touch targets, dock icon alignment and masked/revealed geometry. Existing compactness test keeps its original <=365px Home and <=195px Savings limit at 380px component width. C1 actual App browser test continues to cover viewport widths 320/375/390/430/768/1024/1440px, both themes and locales. All tests must pass before merge.

The new fixture uses Chromium fallback fonts and controlled component widths, not actual mobile Safari text enlargement or a full visual audit. Confirm real fonts, zoom, VoiceOver, safe areas, landscape, installed PWA and keyboard on iPhone. C3 motion/state review and separate notification Phase D/D.1 gates are not changed. No production deployment performed by this phase.
