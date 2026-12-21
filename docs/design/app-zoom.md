# Page and photo gestures · 0.10.2.18

The approved touch default keeps the page at its normal size during pinch and double tap. Journey keeps its own photo gestures and scrollable captions in either mode. The header makes the page pinch option accessible before login. More uses the existing Apply action. Dismissing its sheet discards the draft. Both controls use one native button with switch semantics, an English or Bahasa Melayu label, and a position cue that survives reduced motion.

## Scope and accessibility

- The preference belongs to the browser or installed app. Only an enabled flag is stored locally. If storage fails, the choice lasts for the visit. Other tabs sharing that storage receive changes. No profile or server update is required.
- The touch default is an approved exception to the general pinch guidance. Keep the scalable viewport, keyboard and browser controls, OS magnification and larger text. Touch panning remains native. Permit pinch on ordinary pages when enabled. When disabled above 1×, defer the restriction until the user has zoomed out.
- Keep the WebKit guard specific to touch devices and the disabled state. Guard the transition from magnified pages back to 1× until touch-action repaints. Retain the multi-touch fallback on browsers without directional touch-action support. Leave single touches, pointer delivery to photo gestures and sheet handles, and keyboard events alone.
- Text controls use at least 16px to reduce focus magnification. Savings normalizes viewport height for pinch scale before checking keyboard visibility.
- No change to the album composition, deletion restrictions, data, permissions, notifications or deployment configuration.

## Checks

Use synthetic records and photos. Check both languages, both themes, 320px width, 200% text, reduced motion, focus return, draft cancellation and application, and cross-page persistence. In mobile Chrome check all five destinations, signed-out forms, single-finger scroll, page scale and both Journey photo surfaces with the page option on and off.

On a physical iPhone, repeat in Safari and from the Home Screen. Check form focus with the real keyboard, pinch back to normal size after switching off, rotate with the menu open, scroll a long caption, double-tap a photo, and use VoiceOver to change the switch. Emulation cannot establish iOS acceptance.

Design review used unslop by Damir Sokolovsky (@heydamir), CC BY 4.0, https://heydamir.design/unslop.
