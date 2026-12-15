# Duet

The approved design is implemented on `feat/duet`, based on the More M2 work at `5e4f559ef46ab34b5fe22056312b3f3e2eb47d08`. This branch is for review. A release, deployment and notification activation each remain outside its scope.

## Interaction and presentation

| Area | Behavior |
| --- | --- |
| Home | The couple's anniversary and elapsed days lead. Invalid or unset anniversaries get no fabricated number. The ribbon is a decorative inline SVG that yields space to large type and long durations. The wedding date appears once, with the existing Malaysia calendar rules and a link to More. |
| Savings summary | Both screens use the same progress and remainder presentation, with an accessible progress value. The percentage may exceed 100%. Only the track stops at full width. Zero, an unset target, an unconfigured fund, an exact goal and a surplus have distinct presentations. |
| Contributions | The primary action opens the existing editor. The two people have equal prominence. Details separates combined net contributions and unallocated history and exposes the history action. Pending requests resume in the existing review flow. |
| Savings | The target action sits below the verified balance. The existing target sheet waits for the saved revision and normalized draft before enabling Done. Recent activity and active and archived account management retain their eligibility rules. |
| Privacy | Hiding removes amounts, percentages, account data and editor controls. A generic mask and status occupy the reserved space. Return focus goes to the eye when the reveal button disappears. Hidden mode still identifies the relationship. |
| More | The paired profile, connection state, roles and dates come first. Personal and Account & Privacy retain their existing controls. Long names and translated headings wrap. |
| Navigation | All five hash routes and the desktop sidebar remain. Wedding and Journey explicitly identify planned functionality and link to the dates in More. The usual dock has a single moving bubble. When text outgrows five slots, three links above two preserve order and highlight the current destination. |
| Motion | A short entrance accompanies the authorized shell. Home sections do not replay separate entrance animations on refresh. Existing sheet dismissal, focus return and reduced motion behavior remain. |

## Data and verification

The existing verified summary is authoritative. No server, persistence, authentication, service worker, configuration, migration, lockfile or release metadata changes are included. All checks use local synthetic fixtures. The tests cover expired or denied summaries, refreshed revisions, masking, duplicate prevention, retry and reversal paths. The preview contains illustrative records only.

The sample accounts hold RM 9,600.00 and RM 3,000.00. Their balance is RM 12,600.00, or 63.0% of RM 20,000.00, with RM 7,400.00 remaining. Personal net amounts of RM 6,500.00 and RM 5,500.00 add to RM 12,000.00. RM 100.00 of unallocated history remains separate. Reviewing a further RM 250.00 for the first account gives an estimated RM 9,850.00 for that account.

Local verification on 14 December 2026 included the frozen install, audit, 189 passing tests with zero skipped, TypeScript and Vite. The browser checks used headless Chromium with a local launcher adapter for DOM dumps and the existing DevTools fixtures. They included 224 keyboard focus checks, 640 Home cases and 1,920 Savings cases. A separate built-app review exercised five tabs in English and Bahasa Melayu with bundled test responses and local fonts at seven widths and three text sizes. These checks do not establish physical iPhone behavior or release readiness.

## Physical iPhone acceptance before release

Use an authorized isolated build with synthetic records.

- [ ] Check Safari and Home Screen mode in portrait and landscape, including safe areas with the browser toolbar expanded and collapsed.
- [ ] Switch Pearl, Midnight and System. Check English and Bahasa Melayu at normal and enlarged text sizes. Verify all labels, role names and long amounts remain readable.
- [ ] Check VoiceOver reading order, current tab, button names, hidden status, focus after sheets and Switch Control. Verify Reduce Motion and Reduce Transparency.
- [ ] Check an unset date, an upcoming date, today and a past date. Verify both members can edit, clear and save dates. Check that a stale draft prompts for review. Check return from background across midnight in Malaysia.
- [ ] Hide and reveal on both screens. Confirm no amount is read while hidden. Check stale and expired states, retry, rapid tab changes and browser Back.
- [ ] Check the decimal keyboard, Cancel, discard, review, history and target editing. Use synthetic accounts to test a delayed receipt, correction, reversal and archive or restore.
- [ ] Confirm no notification prompt or delivery. Keep production records out of acceptance testing.
