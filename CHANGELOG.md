# Changelog

## Dock optics and icon size
- Restore full refraction at the sides of the moving lens and soften the top and bottom. Increase dock icons from 21px to 26px while preserving the link layout.

## Adaptive mobile dock
- Widen the lens toward the middle, spring into place after taps and drags, and reveal filled icons only under the lens. Keep the live backdrop and native link targets.

## Live dock backdrop
- Use the live page under the fixed dock during fast scrolling, retain the animated glass selection lens and soften the dock and utility control outlines.

## Mobile control spacing
- Keep Savings and More controls accessible while scrolling. Give Home and album actions more room, separate password recovery from the input and compact the Wedding introduction on short screens.

## Mobile Back navigation
- Slide the outgoing page right when returning from Journey albums, account details and settings. Preserve native history, modal confirmation, focus and scroll restoration. Use instant navigation with reduced motion or without View Transitions.

## Glass controls and a clearer dock
- Share the existing Liquid Glass button renderer across utility buttons and grouped tools. Preserve native controls, names, disabled states and the solid accessibility appearance.
- Reduce dock blur to 1.6px and move the 1px edge treatment below the labels. Preserve the moving lens and high-contrast navigation.

## Mobile dock · Lighter rim
- Fix the reflection at the upper left, soften the inner shading and use one short contact shadow. Preserve the lens, selection pill, blur and navigation geometry.

## Mobile dock · Soft pill and bounce
- Restore the full GlassLens spring. Match the resting pill to the lens width and use one soft fill without a gradient or extra shadow.

## Mobile dock · Static selection on arrival
- Show the final selection pill as soon as the glass lens reaches its destination. Keep the lens visible during movement, press and drag.

## Mobile dock · Clarity
- Reduce the glass blur from 12px to 7px and lighten the tint coverage from 72% to 68%. Strengthen icon strokes, label weight, contrast and the selected gradient in both themes. Keep the existing GlassLens and opaque accessibility modes.

## Mobile dock · GlassLens
- Replace the previous selection animation with the unmodified GlassLens from the same upstream revision as GlassLayer. Tap, hold or drag to select a destination. Keep named navigation links and a static highlight for large two-row layouts, reduced motion and unsupported devices.

## Mobile dock · Liquid Glass preview
- Load clear glass for the five mobile links. Keep the existing selection bubble, native navigation, opaque accessibility settings and CSS frost without WebGL2.
- Vendor the unmodified MIT-licensed GlassLayer, engine and DOM snapshot from bilalgursen/liquid-glass at eb79ea775ff7f099145a2731c4468dc756337fbf.

## Pointer focus
- Keep restored button and link focus after taps without a lingering rectangle. Preserve keyboard outlines, high contrast mode, form fields and selected controls.

## J6.4 — Memory editing
- Separate uploader controls from shared album actions and show the selected photo when editing a caption or moving it.
- Choose a cover from paged thumbnails or restore automatic selection. Confirm discards and preserve stale drafts for review.
- Adapt the sheets to keyboard height, safe areas and reduced motion in English and Malay.

## J6.3 — Visual photo uploader
- Review local thumbnails, add more photos or remove unsaved selections before uploading to one shared date.
- Show confirmed progress, retry one unconfirmed photo or all remaining photos, and reuse prepared request keys. Keep the existing limits of 12 photos and 20 MB per original.

## J6.2 — Let the Photos Speak
- Tap the photo to hide or restore controls and use Expand for the complete viewer. Keep swiping in either album mode.
- Add an uploader initial, adaptive backdrop, expandable captions and a separate Our story sheet in English and Malay.

## J6.1 — Our Story, In Focus
- Move capture and refresh to the journal header. Add a localized Latest shortcut with keyboard focus and access to earlier dates.
- Enlarge postcard covers, group dates, titles and photo counts, and simplify the trail in Pearl and Midnight.

## 0.10.2.19 — Welcome Home · 22 December 2026
- Simplify sign-in, keep the form steady during the initial check, and retain contextual invitation and session guidance.
- Design review with UI/UX Pro Max and unslop by Damir Sokolovsky (@heydamir), CC BY 4.0, https://heydamir.design/unslop.

## More refinements · 22 December 2026
- Clarify workspace refresh and sign-out feedback, simplify the footer, and explain the device zoom setting in English and Bahasa Melayu.

## 0.10.2.18 — Page and photo gestures · 21 December 2026
- Keep pages steady during a pinch or double tap by default. Journey photos still support pinch, double tap and pan. Text entry keeps a 16px minimum and follows larger text settings.
- Enable **Pinch to zoom pages** in the header or under **More → Appearance**. This preference stays in the current browser or installed app. If you switch it off while magnified, pinch back to 1× to finish.
- Keep scrolling, keyboard zoom and system magnification available. Savings accounts for page scale when checking whether the keyboard is open. No changes to shared records, notification delivery or photo permissions. Deletion stays disabled.

## 0.10.2.17 — Photo-only zoom · 21 December 2026
- Pinch from 1× to 4× in the Journey album or complete photo view. Double-tap for 2× or to reset. Pan a zoomed photo with one finger. At 1×, swipe between photos or tap the album photo to see the full frame.
- Keep titles, captions, attribution, pagination and controls in place. Long captions scroll independently. The editor uses at least 16px for text entry.
- Keep the existing zoom button and keyboard controls. Page zoom settings elsewhere, photo permissions, private storage and notification settings are unchanged. Deletion stays disabled.

## 0.10.2.16 — In the moment · 21 December 2026
- Open a Journey album directly in a viewport-sized photograph viewer with the main header, sidebar and mobile dock tucked away. The trail returns with its previous focus and scroll position.
- See uploader attribution and the options menu at the top, with the album title, date, caption, story and pagination at the bottom. Long text scrolls within its own region.
- Fit wider or differently shaped photos and fill the viewport only when cropping at most 25% of either dimension. Tap to see the complete frame and zoom. Keep the warm, neutral matte, restrained contrast scrims and swipe navigation.
- Photo deletion remains disabled. No change to permissions, stored media, database, dependencies or delivery settings.

## 0.10.2.15 — One photograph at a time · 21 December 2026
- Open a Journey postcard to browse its photographs one at a time. Swipe, use the arrows, or tap to view and zoom. Closing the viewer keeps the current photograph selected.
- The three-dot menu contains shared album editing, adding photos and refreshing. Only the uploader sees caption editing and date moves for the current photo.
- Keep full images in frame, limit previews to the current photo and its neighbours, and preserve the selected photo across refreshes. Support English and Bahasa Melayu, keyboard navigation and reduced motion.
- Photo deletion stays disabled. No changes to storage, permissions, the database or notifications.

## 0.10.2.14 — Our Journey · 21 December 2026
- Both partners can add private photos to daily albums and edit shared titles, notes and covers. Only the uploader can edit a caption or move a photo.
- The picker explains in English and Bahasa Melayu that both partners will see uploads and deletion is temporarily unavailable. The API rejects deletion, including requests from older clients.
- Use the dedicated private photo bucket and staged migrations 013–016 with the existing 001–010 database. Keep notifications, push and cleanup jobs off. No change to savings, dates, invitations or authentication.

## Unreleased — Shared milestones
- Both connected accounts can edit the anniversary and target wedding date in More. The editor keeps a stale draft for review when the other person has saved changes.
- Only the date permission changes. No schema, financial, invitation or notification changes.

## 0.10.2.12 — Closer Together (release candidate)
- Clarify net contributions once in the bilingual heading; preserve disconnected-partner status, equal prominence and exact amounts.
- Compact the contribution pair and loading placeholders, distinguish the currency prefix, retain privacy-safe responsive reserves and all existing contribution interactions.
- No backend, database, dependency or notification changes. Separate deployment approval required.

## 0.10.2.11 — Every Penny, Together (release candidate)
- S1: compact Savings balance and six-dot privacy mask; adaptive verified target and private state.
- S2: localized Malaysia date-grouped activity, semantic ledger event icons, explicit MYR spacing and unknown actor attribution.
- S3: unified accounts disclosure, adaptive exact balances, archived history and return-focus restoration.
- S4: neutral activity/account loading placeholders and integrated release verification. Preserve ledger, authorization, existing Home and dock, production data and disabled notifications. Separate deployment approval required.

## 0.10.2.10 — In Perfect Harmony (release candidate)
- Refine contribution alignment and width-based spacing reserves, with explicit visual currency separation.
- Refine Home privacy mask proportions, milestone baseline spacing and mobile section rhythm.
- Preserve dock, safe areas, exact calculations, privacy, localization, and production data. Deployment requires separate approval.

## 0.10.2.9 — The Finer Details (release candidate)
- R1: precompose the Liquid Bubble Dock brand tints for reliable contrast; retain frosted glass, geometry, motion and accessible focus. Use theme-hued bottom fade and mask colours.
- R2: compact the unset wedding countdown and unconfigured goal state; refine contribution spacing and loading skeletons while keeping monetary precision and masked/revealed geometry.
- R3: tighten the personalized greeting, emphasize the existing relationship duration and standardize currency separation. Preserve Malaysia civil dates and localization.
- R4: integrated release verification and rollback/physical iPhone acceptance plan. No backend, database migration, credential, notification or dependency change. Deployment requires separate approval.

## 0.10.2.8 — The First Look (release candidate)
- Integrate the approved bilingual shell, accessibility, text reflow and interaction refinements.
- Add verified wedding countdown and relationship milestones, responsive Home composition and contextual actions.
- Unify wedding-date validation and keep keyboard focus clear of the floating dock.
- Preserve existing finance logic, security, production records and notification hold; no migrations. Physical iPhone acceptance and controlled deployment remain separate release gates.

## 0.10.2.7 — Silken Loading
- Replace initial Home and Savings financial loading indicators with theme-aware, layout-shaped skeletons and a soft left-to-right shimmer. Include contribution history and editor reads. Ready content retains the existing reveal animation; refreshes keep verified data visible.
- Skeletons are decorative, inaccessible as controls, contain no financial values and respect Reduce Motion. Preserve errors, empty states, action confirmation and privacy.


## 0.10.2.6 — Soft Arrival
- Gently reveal verified Home and Savings content when it first becomes available, with a short opacity and vertical motion transition. Keep already loaded data stable during refreshes and privacy toggles; respect Reduce Motion. No loading delays or retained sensitive exit content.


## 0.10.2.5 — Gentle Landing
- Add an independent safe-area-aware bottom-page fade and softly masked backdrop blur behind the floating navigation. Preserve the existing dock styling and motion, page layout and financial logic.
- Hide the decorative layer on desktop, contextual financial views and keyboard mode; respect reduced transparency and keep underlying controls interactive.


## 0.10.2.4 — Soft Focus
- Refine the Liquid Bubble Dock with a subtle 12px backdrop blur and translucent Pearl/Midnight surfaces, legible labels, opaque fallback and reduced-transparency support. Preserve geometry and navigation motion.


## 0.10.2.3 — Typography polish
- Use normal sentence-case UI typography for savings target status and amounts, with muted supporting text and no extra tracking.


## 0.10.2.2 — Quietly Refined
- Consolidate the savings target into one compact row with a native editor sheet and discard/clear confirmations.
- Simplify activity layout and hide redundant default account labels in single-account activity. Keep management and archive access with interruptible opening/closing motion and reduced-motion support.
- Preserve ledger logic and production records.


## 0.10.2.1 — Simply Together
- Use Wedding Savings automatically during guided setup; optional naming under Additional options and a zero-start default. Opening balances still do not count as individual contributions.
- Select a sole shared savings account automatically; preserve selection for multiple accounts and explicit review.
- Savings prioritizes contribution recording, target and recent activity, with account details and archives inside Manage savings. Existing ledger and authorization unchanged.


## 0.10.2 — Built by Both of Us
- Introduce self-attributed recorded contributions and audited full reversals, exact shared financial snapshots, compact Home contribution totals, bilingual review and receipt sheets, and signed Savings history.
- Add immutable attribution migration 010; opening balances and pre-existing records are not backfilled. Preserve existing financial privacy and ledger constraints.
- Activation requires isolated recovery rehearsal, passing release checks and a production recovery checkpoint. No bank synchronization; current history is bounded to 100 contribution events. Uncertain requests retain their key in memory only.


## 0.10.1.7 — Room to Grow
- Compact Home and Savings balance cards through tighter padding, row spacing and reserved privacy slots. Preserve all information, 44px controls, financial privacy and the existing ledger.


## 0.10.1.6 — Still Together
- Preserve Home and Savings card dimensions across privacy toggles with shared balance and goal slots. Render neutral placeholders instead of retaining concealed financial values. Keep information disclosure open when toggling privacy. No ledger or database changes.


## 0.10.1.5 — Space to Breathe
- Dedicated compact Savings summary, goal-first overview, horizontal account identity, contextual mobile navigation, recent activity preview and archived account dates.
- Consistent privacy icons, label-based account icon hints, no financial or database changes.


## 0.10.1.4 — Clarity in Every Detail
- Dedicated account view, compact balance and settings lists, collapsed archived accounts, account-scoped history and signed financial adjustments.
- Improved typography, contrast, privacy, scroll/focus restoration and keyboard-aware mobile navigation. No database migration or financial ledger changes.


## 0.10.1.3 — Room to Change
- Add immutable account revisions, opening balance corrections, eligible reset, archive and restore; preserve original records and goal by default.
- Compact Savings overview, account details, recent opening/correction activity, review sheets, cancellation and receipts.
- Encrypted synthetic backup v3 and isolated cloud D1 lifecycle/recovery rehearsal. Real iPhone interaction and partner sync still require user testing.


## 0.10.1.2 — Our First Step
- Promote the tested finance schema to an additive migration, enable initial wedding fund setup after verification, preserve existing records, and document recovery and rollout restrictions.


## 0.10.1.1 — A Promise Kept
- Guided bilingual setup, confirmation, server-confirmed completion, protected target clearing and refined masked card.
- Atomic optional target, account and opening creation; revision guards and conflict recovery. Financial activation remains gated until verification.


## 0.10.1 — For Our Forever (4.2D interface)
- Add bilingual wedding fund and Savings setup, exact formatting, default-hidden device privacy and bounded in-memory freshness.
- Stage atomic first shared account plus opening balance, conflict-safe shared target management and tests. Financial production activation remains disabled.


## 0.10.1 — Financial Bridge (4.2C staged)
- Add a secure, disabled-by-default savings summary and audited target revisions; checked sen aggregation and exact progress states.
- Extend offline encrypted backup rehearsal to financial accounts, ordered transactions and target history without restoring access. No live database migration or financial UI.


## 0.10.1 — Our Wedding Fund (4.2B staged foundation)
- Add staged, server-only integer-sen ledger, guarded prepared statements and immutable financial events; synthetic SQLite regression coverage. No live migration, API or financial UI until backup/restore and summary work is complete.


## 0.10.0.1 — A Personal Touch
- Finalize the Home greeting with stacked responsive typography, sentence-case MYT date, contextual Lucide icon, connection-aware localized copy and staggered entrance motion.
- Retain saved names, existing theme/navigation/session behaviour and reduced motion. No financial cards, network polling, schema or production data changes.


## 0.10.0 — A New Beginning
- Phase 4.1: authenticated Home greeting uses the saved display name and language, Malaysia-local date and time-of-day. Refresh on minute boundaries and foreground return without network polling.
- Responsive editorial greeting using existing brand tokens, safe areas, Pearl/Midnight and reduced motion. Preserve existing navigation, onboarding and data. Financial cards and other dashboard features remain unimplemented.


## 0.9.6.9 — Softly in Motion
- Shared native sheet lifecycle for More, settings and discard confirmations: circular close controls, bidirectional motion, backdrop dismissal, handle swipe, scroll lock and focus restoration.
- Preserve reduced motion, keyboard focus indicators, busy guards, authentication and production records. No database or provider configuration changes.


## 0.9.6.8 — Invitation Recovery
- Allow deliberate resends after provider submission and server cooldown; distinguish email submission from delivery. Verified activation always takes precedence and blocks retries.
- Reuse existing owner-authorized, rate-limited invitation endpoint; keep workspace invitation ID and account records intact. Earlier provider activation links may be superseded. No schema, secret or SMTP changes.


## 0.9.6.7 — Closer Together
- Compact owner invitation layout, distinct provider submission/activation progress, contextual expired/revoked notice and always-available status refresh when sending is the primary action.
- Keep existing server authorization, invitation records, recipient onboarding and settings sheets unchanged. Automatic email requires a dedicated server-only Supabase secret and explicit Worker flag; no credential values in source.


## 0.9.4 — Secure by Nature
- Encrypted server-side renewable sessions with 8-hour absolute and 30-minute inactivity limits; legacy sessions remain access-token bounded.
- Durable D1 compare-and-swap refresh claim, conditional completion/revocation, fail-closed handling for uncertain refresh, and no schema change.
- Contextual login notice, allowlisted destination restoration, private connection recovery and retry. Existing invitation/account data preserved.

## 0.9.3.1 — Our Little World
- Dedicated responsive More settings page with compact member identity, grouped personal/shared and account settings, real last-checked time, and no placeholder labels.
- Owner-only milestone edits preserved; partner reads the same saved dates. Existing invitation management and profile edits retained, with consistent settings return and focus restoration.
- Native modal sign-out confirmation, reduced-motion support, actual membership-driven monogram transition, version injected at build time. No database or credential changes.

## 0.9.3 — Together in Sync
- Member-scoped partner identity in workspace snapshot, real partner summary and role in More, manual refresh and 30-second refresh while recently active in visible More settings. No persistent polling while idle.
- Workspace edit reflects the actual joined partner. Existing invitation lifecycle and data unchanged.
- SQLite integration tests execute production SQL and migration triggers against isolated disposable accounts, including isolation, revocation, expiry, replacement, membership and shared date updates.

## 0.9.2 — The Invitation
- Dedicated editorial recipient entrance, verified inviter identity, explicit accept, safe expiry/unavailable recovery and account switching.
- Membership confirmation before paired monograms and in-app transition; no schema or credential changes. Tests cover preview transport and SQL eligibility guards.

## 0.9.1 — Partner activation readiness
- Protect the existing single-couple workspace at the server write boundary: additional approved accounts must join rather than create another space. Expose server-derived eligibility to onboarding.
- Accept a shared invitation link or paste it after sign-in, and show actual account activation guidance. No public registration or automatic allowlisting. Existing owner and saved data preserved.

## 0.9.0 — Better, Together
- Compact invitation envelope, verified-recipient email, actual expiry, single-use hashed token, native sharing/copy, replacement and revocation with confirmation. Manage later through More.
- Conditional acceptance by an already approved, email-confirmed account; atomic membership and progress via D1 trigger. No change to allowlist or account provisioning. Partner activation and two-account testing remain pending.

## 0.8.2 — A Future for Two final polish
- Compact saved-profile monogram and visibly unoccupied partner slot, with a one-time connection entrance. Unified milestone timeline, localized civil-date formatting and native date controls.
- Lift unsaved workspace draft into the persistent onboarding shell to preserve selections on previous-chapter navigation. Direction-aware motion, stable saving feedback, focus visibility and reduced-motion support.
- Existing workspace endpoints, database schema, authorization and Chapter 01 visual styling retained. Partner invitation remains pending.

## 0.8.1 — A Future for Two
- Create one authenticated workspace per owner with atomic membership and saved Chapter 02 progress. Optional civil-calendar dates use Malaysia timezone and validation. Persist and edit via More; authorization is server-side, no client-provided owner or membership IDs.
- Extend the existing onboarding shell with Chapter 02 and an honest Chapter 03 pending screen. Preserve Chapter 01 and navigation. Partner invitations, join flow and shared financial data remain pending.

## 0.8.0 — The First Chapter
- Authenticated personal profile persistence with a D1 migration, session-derived owner, strict name/locale validation, same-origin writes and no-store responses.
- Approved editorial onboarding, live monogram, animated language bubble, accessible focus and reduced-motion styles. Save confirmation and actual progress; later chapters marked unavailable.
- Restore saved profile on sign-in, skip completed Chapter 01, edit via More. Keep existing app navigation and authentication backend intact. Added profile contract tests.

## 0.7.6 — Seamless authenticated navigation
- Keep the app shell and Liquid Bubble Dock mounted during section changes; only section content changes.
- Revalidate sessions in the background on hash changes, coalescing overlapping requests and throttling recently successful checks to 15 seconds. Recheck on visibility return and block on restored history documents or initial entry.
- Fail closed on invalid sessions or unavailable verification; provide retry, prevent stale in-flight verification from overriding logout, and bound client session checks to 15 seconds. Server authorization and session policies unchanged.

## 0.7.5 — Login focus polish
- Remove the duplicate native input focus rectangle from the login email and password fields. Preserve the existing rounded theme-aware focus ring on the containing field and keyboard focus on buttons.
- No authentication, credential handling or session changes.

## 0.7.4 — Worker transport compatibility
- Use manual redirect mode with explicit rejection of redirects for Supabase authentication, identity checks and logout. Preserve the runtime fetch receiver using an arrow wrapper.
- Retain timeout, fixed HTTPS provider validation, credential isolation and session allowlist. Add receiver and redirect regression tests. No account changes.

## 0.7.3 — Authentication troubleshooting
- Distinguish network, upstream, response, rate-limit storage and session-creation service failures with fixed non-sensitive diagnostic references. Keep invalid credentials generic and preserve authorization checks.
- Production account allowlist corrected after verified identity recreation; no account identifiers or secrets in source.

## 0.7.2 — Phase 3.3C First account activation
- Confirmed both required Worker secret bindings exist and exactly one approved account is enrolled. Enable authentication in production configuration while retaining server-side allowlist, expiry and origin enforcement.
- No secrets, account identifiers or credentials in source. Real sign-in/sign-out and iPhone verification pending deployment and user testing. No refresh, recovery or invitation changes.

## 0.7.1 — Phase 3.3B Live gateway
- Worker-first protected document routing, same-origin auth API, Supabase identity verification adapter, D1 binding and explicit activation switch.
- Login and sign-out UI wired to server, no app shell displayed without session verification; login remains disabled while configuration/enrollment incomplete.
- Added mock gateway tests. Access-token-only expiry remains; refresh rotation, real account activation and recovery deferred.

## 0.7.0 — Phase 3.3A Secure session foundation
- D1 auth schema, explicit user allowlist, opaque hashed session IDs, AES-GCM vault, expiry and local revocation.
- Staged server auth handler with same-origin checks, rate limits, bounded request bodies and no-store responses. Added mock security contract tests.
- Deliberately leave the production login preview disabled; no live routes, refresh tokens, provider-side logout or protected data yet.

## 0.6.2 — Signature Entrance Final Polish
- Pill-shaped tonal fields, lighter icons, softer disabled-only borders, 16px input text and retained focus outlines.
- Glass arrow accent on the gradient action, enabled-only press feedback, and login-scoped bubble theme selector.
- Tighter vertical rhythm and staggered entrance with focus/reduced-motion overrides.
- Preserve logo, heading, preview warning, return link, desktop layout, server authentication code and all disabled credential controls.

## 0.6.1 — Signature Entrance
- One Parisienne wordmark, white in Midnight and maroon in Pearl; subtle brand-colour ambience without decorative duplication.
- Clearer editorial hierarchy, compact mobile spacing, rounded tonal fields, quieter but explicit preview notice and streamlined invitation/footer layout.
- Refined desktop gradient panel, safe-area spacing and reduced-motion-aware entrance transition.
- All credential, recovery and activation controls remain disabled; password visibility affordance is disabled in preview too. No authentication endpoints, provider code, session logic or existing app shell changed.

## 0.6.0 — Phase 3.2 Private Entrance preview
- Responsive standalone login design at #login-preview; no credentials collected and no fake authentication. Existing shell remains accessible only as a public design preview.
- Server-only Supabase password grant verifier and five mock contract tests; tests run before the existing build.
- Provider configuration checklist. Live authentication, session store, protected routes and recovery remain blocked until provider setup and security integration.

## 0.5.0 — Phase 2.3 Desktop Sidebar
- Responsive application shell switches to a sticky, rounded desktop sidebar at 1024px and above; mobile and tablet retain the approved Liquid Bubble Dock.
- Shared five-section routes, accessible active links, theme-specific translucent selection, and signature monogram footer.
- Existing header component, theme settings and mobile navigation source remain unchanged; desktop-only alignment overrides.
- No dashboard, account or financial functionality introduced. Browser/device verification pending.

## 0.4.3 — Liquid Bubble Dock
- Full-height translucent bubble encloses selected icon and label, with no outline and a softened highlight.
- Direction-aware stretch, glide and settle using a 420ms CSS position transition and Web Animations API deformation; rapid taps retarget position, unsupported browsers retain a CSS slide, reduced motion disables both effects.
- Thinner inactive icons, subtle selected icon enlargement, semibold selected label.
- Preserve 66px minimum dock height, fully rounded silhouette, safe areas, header, routes and theme settings.

## 0.4.2 — Rounded Bubble Dock
- Fully pill-shaped dock with a 66px minimum overall height.
- Replace underline with a translucent 46×31px oval gradient bubble behind the active icon; adapt colours to light and dark themes.
- Gentle 360ms spring-like sliding motion, subtle active icon lift and scale, and stronger selected label.
- Retain accessible touch targets, safe-area positioning, reduced-motion support, routes and approved header.

## 0.4.1 — Signature Dock
- Slim 64px floating navigation, 28px radius, softer theme-specific surfaces, borders and shadows.
- Replace the active icon capsule with a sliding 15×3px gradient underline. Dark mode uses a brighter rose-to-lavender indicator for contrast.
- 21px icons, 11px labels, subtle icon lift and spring-like press/release feedback.
- Shorter page fade, reduced-motion support, full-size tap targets and landscape-safe horizontal insets.
- Preserve header, navigation destinations, appearance settings and placeholder content.

## 0.4.0 — Phase 2.2 Mobile navigation
- Floating five-section navigation with an animated gradient active indicator, Lucide icons, safe-area spacing and reduced-motion support.
- Real hash-based navigation, refresh and browser back/forward support; clearly marked feature placeholders.
- Approved header unchanged. Desktop uses the same navigation temporarily until Phase 2.3 sidebar.
- Production build and iPhone rendering pending verification.

## 0.3.1 — Header refinement
- Use the Parisienne wordmark alone in the header; retain signature R in brand assets.
- Reduce mobile header height from 74px to 62px, desktop from 88px to 78px.
- Replace hard divider with a fading hairline and use a smaller appearance control with a 44px hit area.
- Refine appearance popover and preserve system/light/dark selection, focus return and reduced motion.
- Apply the saved appearance before React mounts to reduce theme flash.
- Safari and production deployment verification pending.

## 0.3.0 — Phase 2.1
- Responsive sticky header, approved signature monogram, Parisienne wordmark.
- System/light/dark appearance preference, keyboard dismissal and persistent setting.
- Safe-area spacing and reduced-motion support.
- Initial source import. SVG assets included; PNG PWA icons and deployment pending.
- Build and actual iPhone behavior not yet verified.

## 0.9.4.1 — A Way Back
- Password recovery request/reset UI, provider recovery proof and server-side cooldown; disabled until SMTP and recovery template are configured.
- Additive D1 password reset fence and conditional login issuance prevent stale password login during reset; revoke old app sessions before update. No existing records changed.

## 0.9.4.2 — An Invitation for Two
- Gated account activation using administrator-issued Supabase invite proof, server-verified email and current pending workspace invitation.
- Dedicated short-lived activation cookie, encrypted credentials, conditional one-time claim and account approval, no automatic workspace membership.
- Compact bilingual activation steps with password validation, accessible progress, light/dark and reduced motion. Email setup and live test required before enabling.

### 0.9.4.2 — Recovery rollout (2026-12-03)
- Enable production password recovery after confirmed SMTP delivery and user confirmation of template setup.
- Keep partner activation disabled. No data migration or account credential change. End-to-end owner reset and sign-in verification pending.

### 0.9.4.2 — Partner activation rollout (2026-12-03)
- Verified completed owner recovery and subsequent authenticated session; existing workspace records unchanged.
- Enable partner account activation after owner approval and confirmation of pending invitation. Preserve recovery and all existing bindings. No database migration or account provisioning. End-to-end partner onboarding verification pending.

### V0.9.5.1 — Refined Beginnings (2026-12-03)
- Distinguish missing, malformed and unverified activation links; show progress only for eligible stages. No verification or workspace membership is implied by URL syntax.
- Compact mobile authentication spacing, clear disabled actions, independent password visibility, accessible stage focus and reduced-motion transitions. Preserve desktop editorial layout and brand tokens.
- No backend, migration, email, invitation or account changes. Add activation fragment classification regression tests. Real iPhone rendering and partner onboarding remain pending.

### V0.9.5.2 — Foundation Assurance (2026-12-03)
- Tighten document script CSP and deny plugin objects; preserve the existing pre-render appearance initializer through a same-origin static asset.
- Prevent duplicate concurrent login submissions and improve form busy semantics.
- Pin build tooling to observed versions; bootstrap a real dependency lockfile in Cloudflare CI. Add security-header regression coverage and backup/recovery runbook.
- No database migrations, production data writes, credentials or approved design changes.

- Replace temporary lockfile bootstrap with committed Bun lockfile and frozen dependency validation. Pin Wrangler to the previously successful deployment version.

### V0.9.5.3 — Security Assurance (2026-12-03)
- Patch @babel/core 7.28.5 → 7.29.6 (GHSA-4x5r-pxfx-6jf8) and ws 8.21.0 → 8.23.0 (GHSA-37g9-w4hg-h9qr).
- Resolve against previous lockfile; isolated frozen install, Bun audit (0 advisories, 220 packages checked), 50 regression tests, TypeScript and Vite build passed. Require audit before production build and deployment.
- No application source, styling, schema, auth configuration or production data changes.

### V0.9.5.4 — Data Assurance (2026-12-03)
- Add synthetic-only AES-256-GCM durable snapshot and in-memory SQLite restoration rehearsal using existing migrations. Restore disabled subjects, omit ephemeral auth grants, validate integrity and fail closed on schema drift.
- Add seven data-assurance regression tests and an operational runbook; no production data export, provider mutation, migration, UI or runtime code changes. Real off-site backup and separate hosted D1/Supabase restore remain outstanding.

### V0.9.6.1 — Our Little World (2026-12-03)
- Refine More: equal partner identity, server-driven invitation status, compact milestones, personal and account groups, truthful security/privacy/release information, synchronized appearance sheet and restrained footer.
- Reuse existing profile/language editor, recovery flow and authorized invitation APIs. Restore settings scroll and focus; retain shared dock, theme tokens and backend. No data migrations or automatic writes.
- Add three connection-state regression tests; real iPhone/desktop visual review remains required.

### V0.9.6.2 — Our Milestones (2026-12-03)
- Dedicated Pearl/Midnight date editor, native inputs, optional clear controls, Malaysia calendar previews, validation, dirty-state confirmation and successful-save feedback. Preserve original onboarding.
- Add same-origin, owner/session-authorized PATCH compare-and-set against original date values; stale edits rejected atomically, with explicit latest-date review. Existing onboarding PUT contract retained. No schema migrations or automatic production writes.
- Add five regression tests for date logic, authorized conditional updates, conflicts and clearing. Browser beforeunload protection is best effort; device acceptance remains required.

### V0.9.6.3 — Personally Yours (2026-12-03)
- Dedicated profile settings editor with live compact identity, normalized Unicode validation, native language radios, contextual entry, save feedback and discard protection. Original onboarding retained.
- Share settings frame, save actions, discard sheet and unload guard with milestone editor; retain existing theme and date layouts.
- Atomic authenticated profile PATCH compares original name and locale, preserves onboarding and membership, rejects stale updates and isolates accounts. Existing PUT onboarding contract remains unchanged. No migration or automatic production writes.
- Four new regression tests for shared normalization, dirty state, PATCH security and real SQLite concurrency/isolation.

### V0.9.6.4 — Together at Last (delivery foundation)
- Clearly distinguish private-link creation, local email drafting, activation and acceptance. Add a real preaddressed email-draft action and bilingual next steps; preserve the existing invitation and approval flows.
- Add safe mailto construction tests and administrator email setup/template documentation. Automatic sending and delivery tracking remain blocked on provider setup; no credentials or migrations introduced.

### V0.9.6.5 — Seamless Invitations
- Optional server-only Supabase activation-email requests from owner invitation screen, restricted to the active pending recipient, with same-origin/session checks, durable cooldown and daily limits. No provider credentials in source. Keep separate private workspace link and verified explicit acceptance.
- Disabled unless ACTIVATION_ENABLED and INVITATION_EMAIL_ENABLED are true and SUPABASE_INVITE_SECRET is a modern server secret. Provider submission is not inbox delivery. No automatic retries or account deletion. No schema migration.

### V0.9.6.6 — An Invitation for Two
- Compact owner invitation states, server expiry and rate cooldown, shared native settings sheets, bilingual recovery and retained manual sharing.
- Completed activation authorizes discovery and explicit acceptance only for the exact live invitation, verified account and session. No token persisted in browser; no automatic membership. Persistent per-invitation provider outcome; historical unknowns remain unknown.
