# Accessibility and localization standards

Project target WCAG 2.2 AA; not a certification. Source: pinned UI/UX Pro Max v2.15.0 references/quick-reference.md and pro-rules.md; adapt native guidance to browser/PWA. Existing design kept; gaps must be scoped and approved.

## Accessibility acceptance
- Normal text >=4.5:1; large text >=3:1 (24 CSS px regular or ~18.67px bold); essential non-text/control contrast >=3:1. Test composed states, overlays and gradients in both themes. Disabled controls have separate criteria; do not use color alone for meaningful status.
- Existing sample solid-token contrast calculated with WCAG relative luminance: muted/light bg 5.57:1, muted/white 6.10:1, muted/dark surface 7.22:1, muted/dark soft 6.40:1, pearl/purple 9.03:1, lavender/purple 6.25:1, light control border/bg 5.18:1, dark control border/surface 5.14:1. These are only selected pairs, not rendered audit results.
- 44x44 CSS px project touch target, sufficient spacing; WCAG 2.2 AA target-size minimum is 24x24 CSS px subject to its exceptions, not the same as the project's more generous target. Test the whole hit region and spacing. Keep accessible keyboard focus; avoid blanket outline removal. Touch styling can remain subtle while :focus-visible stays visible.
- Native HTML landmark, headings and labels, aria-current for links, named icon controls, appropriate pressed/expanded, progress value/text, errors linked to fields; contextual live status only when necessary. Do not rely on placeholder, tooltip, icon or color alone.
- Keyboard tab order, focus on deliberate route change (not background refresh), usable skip-to-content, dialog focus containment/restoration, Escape and visible close, no focus hidden behind dock/scrim. Support screen reader and switch access, no drag-only interaction. Password manager/paste support; no cognitive authentication test requirement.
- 200% browser text zoom and reflow at 320 CSS px, test text spacing overrides, device largest text settings where applicable; actual iOS Safari and installed PWA test required. Do not suppress zoom. Avoid clipping, tiny essential labels or horizontal scrolling, except genuinely two-dimensional content with an accessible alternative.
- Respect reduced motion, reduced transparency where supported, preserve focus and state during canceled transitions. Verify Safari with keyboard visible, safe areas, portrait/landscape and VoiceOver. Test both themes and languages independently.

## Language contract
Profile supports en/ms, existing app root index.html lang=en and feature wrappers lang=locale. Shared header/sidebar/dock labels and placeholder pages currently hardcoded English; app-level document language and shared copy should follow selected locale on approved implementation. Keep brand name/tagline stable unless explicitly approved translation; use localized accessible labels and validation, dates, empty and loading text, pluralization, and notification preferences. Keep route IDs, hrefs and server enums unchanged; never use translated strings as keys.
Proposed navigation copy for review (not applied):
| Route | English | Bahasa Melayu |
|---|---|---|
| home | Home | Utama |
| savings | Savings | Simpanan |
| wedding | Wedding | Kahwin |
| journey | Journey | Kisah Kita |
| more | More | Lagi |
Test natural Malay labels at narrow widths/large text, adjust only approved layout if necessary. Wedding label is deliberately short to fit the dock; full page headings may use Perkahwinan. The short Journey label is provisional; verify wrapping rather than clipping.

Use MYR and Asia/Kuala_Lumpur, locale en-MY/ms-MY where supported; use date-only civil dates for wedding/anniversary and timezone-aware timestamps for events. Display RM with two fractional digits when monetary precision matters. Keep server amounts integer sen, no float recalculation. Use existing tested formatters, distinguish absent vs zero. Preserve identity, names and user-entered data verbatim; don't translate personal content. Avoid English-only fallback silently for complete features; document any missing strings.
