# Phase 3.2 — Provider setup and login preview
Status: preview UI and server-only credential verifier implemented; live identity not configured. No credential fields are enabled, no authentication endpoint is exposed, no protected shell or session storage yet.

Open the existing Workers site with #login-preview appended to the URL. Both themes work. Return to app preview preserves the existing shell. The #login-preview route is temporary and will be replaced by /login once server routing is integrated.

## Supabase dashboard setup
1. Connect the Supabase integration or create a dedicated Romantika project from the dashboard. Select a nearby supported region (Singapore if available), free plan if suitable. Keep the database password private.
2. Authentication settings: email/password enabled, new user signup disabled, email confirmation enabled. Configure a strong minimum password policy. Do not provision production accounts until the flow is tested.
3. Configure a suitable custom SMTP provider and test invitation and recovery delivery; default SMTP is limited to project team recipients.
4. Set the site URL and exact allowed callback URLs only after the Worker callback endpoints exist. Avoid wildcards and do not redirect tokens to the preview hash route.
5. Store project URL and publishable key as server environment configuration. Any secret keys, encryption keys and SMTP credentials belong in provider/Cloudflare secret stores, never in GitHub or chat. No service-role key is needed for password verification.
6. Phase 3.3 must implement server session persistence, revocation, rotation, rate limiting, CSRF checks, route enforcement, no-store and test/production isolation before enabling fields. Phase 3.4 wires invitations and activation; verified email recovery needs its real callback and delivery test.

## Local/CI checks
npm test runs the server verifier contract tests with mock provider responses (no real credentials or network). npm run build runs these checks before TypeScript/Vite. Integration testing against an actual project and iPhone testing remain pending.
