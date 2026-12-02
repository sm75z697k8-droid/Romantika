# Phase 3.1 — Login design (proposal)

Use the approved Parisienne wordmark, Cormorant Garamond Italic display headings and Plus Jakarta Sans body and forms. Preserve #650000 → #4A0D3A → #5B2A86 signature gradient and Pearl/Midnight theme tokens.

Mobile: full-height safe-area-aware layout, no app navigation while signed out. Wordmark and tagline, generous but compact introductory spacing, "Welcome back, love." heading, email and password fields, accessible password visibility control, forgot password, primary gradient Sign in button, invite-only activation guidance. Existing theme control adapted to the public screen. Footer: "A private space for two." No fictional trust badges. 44px minimum controls, 16px input text to avoid iOS input zoom, keyboard-friendly form, password manager autocomplete, visible focus and inline errors. Reduced-motion support.

Desktop: restrained split layout with gradient editorial brand panel and focused form column; avoid decorative imagery and duplicate wordmarks. Tablet uses mobile layout until enough space exists.

States: ready, submitting, generic authentication failure, verification required, password reset request (generic response), expired/invalid invitation, offline/service unavailable, authenticated session loading. Real activation and recovery must be wired and tested before exposing them as working controls. No collecting passwords in design previews.
