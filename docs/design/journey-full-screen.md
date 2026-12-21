# In the moment — Journey album viewer (0.10.2.16)

Approved direction from the user's full-screen sketch, 21 December 2026.

- Product: a private photo journal for two people planning their life together.
- Character: intimate, reflective, restrained.
- World: a photographic print in a dim room, with a warm, nearly neutral matte.
- Moment: the photograph itself, occupying the entire available web viewport. No decorative illustrations.
- Signature: the existing Cormorant Garamond album title over the photograph, with quiet shared-memory details.

## Review and decisions

The previous album had a centered, rounded photo frame, a separate header and pager, and the usual app header and dock taking vertical space. It also transitioned its width and aspect ratio, requiring layout recalculation as different pictures arrived. The new album removes the outer chrome during viewing, keeps the trail and the existing complete-frame zoom dialog, uses a fixed viewport-size stage, and changes slide transforms only. The brand typography and unrelated screens are retained.

The top bar uses 44 CSS pixel controls, a 14px uploader line and 8px separation. The lower area starts with the real shared album title or memory date (28px at usual phone text size), then its date if needed, caption (14px), shared story if present, and small pagination dots with arrows and a count. All text remains readable at increased text size through wrapping and an independently scrollable detail region. The full-screen image stage uses the actual frame/image aspect ratios and covers only if at least 75% of the source remains visible in each dimension. Otherwise it fits against the warm matte. Tapping always opens the complete photo with zoom. A neutral scrim beneath the overlay text ensures contrast on bright and dark photographs. No looping animation or layout-size transition.

The back button restores the postcard and its prior scroll position. The ellipsis opens the existing shared or uploader-only actions, and overlays are above the full-screen album. No new API calls, storage, permissions, data migrations, or notification changes. No photo deletion control. No private photos are included in test fixtures. The iPhone operating system retains ownership of the status bar, browser chrome, home indicator and pinch gesture.

Design review used the repository's approved design standards and unslop by Damir Sokolovsky (@heydamir), CC BY 4.0, https://heydamir.design/unslop. The actual interface is implemented in Romantika's own components.
