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

The back button restores the postcard and its prior scroll position. The ellipsis opens the existing shared or uploader-only actions, and overlays are above the full-screen album. No new API calls, storage, permissions, data migrations, or notification changes. No photo deletion control. No private photos are included in test fixtures. The iPhone operating system retains ownership of the status bar, browser chrome and home indicator. The original release used page pinch zoom.

Design review used the repository's approved design standards and unslop by Damir Sokolovsky (@heydamir), CC BY 4.0, https://heydamir.design/unslop. The actual interface is implemented in Romantika's own components.

## Photo gestures (0.10.2.17)

The original album and complete viewer both requested browser pinch zoom. The viewer button also enlarged the image by resizing its layout box, making it difficult to keep a specific detail in view. Caption fields inherited 14px labels. The update preserves the approved composition, typography and controls. Only the photograph moves during a pinch.

- The album and complete view share one gesture handler. Pinching about the midpoint scales the selected image from 1× to 4×. Panning stops at the image edge. Double-tap centres 2× on a detail or restores the original framing. A touch tap waits 260ms to distinguish it from a double-tap. Activating the photo with the keyboard is immediate.
- Zoomed images pan with one finger. A remaining finger after a pinch cannot start a swipe. Returning to 1× restores horizontal swiping. The complete view keeps the zoom button. Keyboard users can zoom with +, reset with − or 0, and pan with arrows. Changing photos, closing the viewer or resizing the photo area resets the transform.
- Gesture handling is scoped to the open album. Captions, including the byline in the complete view, keep native vertical scrolling. Form controls use at least 16px for text entry. Preserve browser zoom controls, text resizing and the viewport meta tag. No source image, caption, or zoom state is written during viewing.
- Test with synthetic photographs only. Check both photo surfaces, caption position, browser scale, touch cancellation, focus and navigation. On a real iPhone, compare Safari and the installed app, especially pinch-to-pan, caption scrolling, keyboard focus, rotation and VoiceOver.

## J6.2 — Let the Photos Speak

In the album, one tap hides or restores the controls. Hidden controls are inert. Swiping preserves this mode and shows the complete composition. Escape resets zoom, restores controls, then returns to the trail. Expand beside the author opens the separate complete viewer with explicit zoom controls.

A contained photo fits between the header and footer. Its backdrop uses a 16 × 24 canvas sampled from the loaded frame without a separate download or persistent storage. Reduced transparency uses a solid matte. The author initial comes from the existing display name.

Long captions start at two lines. Expansion resets on photo change. Our story opens an accessible sheet only for a nonempty album note. Up to five photos use dots and longer sequences also show a counter. The accessible position remains available throughout.

Device acceptance remains pending. Compare Safari and installed mode for tap versus double-tap, rotating during zoom, landscape captions, VoiceOver focus return, and bottom safe areas. Use synthetic memories only.
