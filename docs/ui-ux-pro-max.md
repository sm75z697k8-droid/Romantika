# UI/UX Pro Max — Romantika

Development-only agent skill installed in `.agents/skills/ui-ux-pro-max/` from [UI/UX Pro Max v2.15.0](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/v2.15.0/.claude/skills/ui-ux-pro-max). The 47 skill, data, reference and Python files retain the upstream Git blob hashes. The upstream development test suite is not vendored; the MIT license is included. No npm/runtime dependency or app changes are required.

For UI/UX work, use the skill as advisory design intelligence. Preserve Romantika's approved branding, typography, layout, existing functionality, accessibility, security, and private data. Do not submit personal or production data in queries. Do not overwrite existing design tokens or design-system files automatically. Obtain approval for major design changes. Keep recommendations separate from implementation and verify actual behavior.

From the repository root (Python 3 required), smoke-test with:

```sh
python3 .agents/skills/ui-ux-pro-max/scripts/search.py "mobile navigation" --domain ux
python3 .agents/skills/ui-ux-pro-max/scripts/search.py "fintech dashboard" --design-system -p Romantika
python3 .agents/skills/ui-ux-pro-max/scripts/search.py "form validation" --stack react
```

These commands are read-only without persistence options. The skill is repository-scoped for compatible coding agents, not installed as a ChatGPT app plugin. Update only after reviewing a pinned upstream release.
