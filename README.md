# Romantika

A future we build together.

Phase 3.3C — First account activation (v0.7.2). Approved V0.2 brand: Parisienne, Cormorant Garamond Italic, Plus Jakarta Sans and maroon-to-purple palette.

Private couple planning application. Header and five-section navigation are implemented. Section previews are placeholders; no authentication, financial data or completed dashboard yet. Desktop sidebar activates at 1024px; narrower screens retain the mobile dock.

Development: `npm install`, `npm run dev`, `npm run build`. Commit a reviewed lockfile after the first successful install. Cloudflare deployment will be configured separately. Never commit credentials or private financial data.

Login: `/login`; protected shell: `/app`. The form is disabled until secure authentication is configured and an approved account is enrolled. See `docs/phase-3/provider-setup.md`. Run `npm test` for mock provider checks.

Phase 3.3A stages server-only session modules and D1 schema; see `docs/phase-3/session-foundation.md`. Live authentication remains disabled.

See `docs/phase-3/live-gateway.md` for activation requirements. Authentication is enabled in production configuration; the Worker still fails closed if required bindings or account authorization are missing.

V0.8.0: The First Chapter. Apply `server/migrations/002_profiles.sql` before deployment. See `docs/phase-3/personal-profile.md`.
