# Converto UI/UX Design

## Product summary

Converto turns Markdown and content copied from AI chats into polished HTML, DOCX, and PDF documents. The primary experience is a focused writing workspace: enter or paste content, inspect a live rendering, optionally refine it, then copy or export the result.

This document describes the current product experience and a visual direction informed by the supplied dark-line and brown-paper texture references. The texture images are visual references only; they are not currently installed as application assets.

## Design goals

- Make the path from pasted content to a usable document obvious.
- Keep writing and rendered output close together on larger screens.
- Preserve access to core actions—especially Copy and Export—on smaller screens.
- Make complex content such as equations, tables, code, and images easy to review.
- Keep the editor interface visually quiet enough for long-form work.
- Make export choices understandable before the user commits to a download.

## Audience and primary tasks

Converto is for people who want to reuse or author structured content without manually rebuilding its formatting in another document editor. Typical tasks are:

1. Paste Markdown or copied AI-chat content, or write directly in the editor.
2. Add tables, equations, code, images, or highlights using the editor toolbar.
3. Review the live preview, edit it if needed, and check content statistics.
4. Copy formatted content or export as PDF, DOCX, or HTML.

## Information architecture

### Workspace

- **Header:** Converto identity, editable document name, How to Use, Copy Formatted, and Export.
- **Editor:** Markdown input with insertion actions for tables, equations, code, images, highlights, and sample content.
- **Preview:** Rendered document, refresh and editing controls, and rich-paste support while editing is enabled.
- **Statistics:** Word, character, paragraph, and heading counts when content is available.
- **Help section:** A short copy/paste/export workflow and a summary of core features. It is revealed with How to Use.
- **Export panel:** Document name, output format, theme, styling and page-number options, and export/copy actions.

### Responsive layout

- **Wide desktop:** Editor and preview appear side by side, with synchronized scrolling.
- **Tablet and compact desktop:** The workspace becomes a single column.
- **Mobile:** Write and Preview tabs show one workspace pane at a time. A fixed bottom action bar keeps Copy and Export available; statistics are shown with the preview. The export panel becomes a bottom sheet.

## Key interaction flows

### Write and review

1. Start with an empty editor, paste content, or use Load Sample.
2. Markdown changes update the preview immediately.
3. Editor and preview scrolling stay aligned where possible.
4. Enable Editing to make final changes in the rendered preview. The editing toolbar offers basic text formatting, clear formatting, delete, undo, and redo.
5. Refresh restores the preview from the current Markdown.

The empty preview should explain what the tool does and give a clear first step. Avoid making the welcome state visually compete with the user's document once content is present.

### Copy

Copy Formatted should communicate that it copies the converted result, not the raw Markdown. Keep this action available in the header on larger screens and in the mobile action bar on phones.

### Export

1. Open Export to reveal a modal side panel on desktop or bottom sheet on mobile.
2. Set a document name, select PDF, DOCX, or HTML, and choose a color or black-and-white theme.
3. Set Include Styling and Page Numbers where available.
4. Start the export and show a clear in-progress state until the download is ready.
5. Allow dismissal using the close button, backdrop, or Escape.

The selected format should be visually distinct, but selection must not rely on color alone. Keep the primary action explicit (for example, “Export to PDF”).

## Visual direction

### Current visual baseline

The application currently uses a dark glass-style interface: a deep navy/plum gradient, translucent panels, soft blur, rounded corners, and cyan-to-violet accents. The existing CSS palette includes:

| Role | Current value / treatment |
| --- | --- |
| Main background | Layered gradient from `#0a0515` through plum and navy |
| Primary accent | Cyan `#66e4ff` |
| Secondary accent | Magenta `#d946ef` |
| Highlight accent | Pink `#f472b6` |
| Main text | White |
| Muted text | Translucent white |
| Panels | White translucent fills with subtle borders and blur |
| Primary buttons | Cyan-to-magenta translucent gradient |

Use the existing design as the implementation baseline; this document does not imply that a theme or layout change has already been implemented.

### Texture references and recommended use

- **Dark fine-line texture:** Use only as a subtle app-shell or editor-surface detail if it remains low contrast. It should not sit behind dense text, controls, or the document itself.
- **Brown paper texture:** Use as inspiration for a restrained warm document canvas in the preview, if a paper-like preview treatment is introduced. Keep the text dark and ensure links, code, tables, and equations remain readable.
- Avoid placing both textures prominently in the same viewport. Texture is decorative; it must not reduce contrast, compete with content, or be assumed to appear in exported files.
- The default export should remain clean and predictable. Any textured document export would need to be an explicit, separately designed option.

### Surface hierarchy

1. **App shell:** Deep, quiet background with restrained ambient gradients.
2. **Workspace panels:** Slightly raised glass surfaces with clear boundaries.
3. **Input and document surfaces:** Strong contrast and readable content; the editor remains dark in the current theme. A warm paper preview is a possible refinement, not current behavior.
4. **Actions:** Cyan/violet primary emphasis; neutral secondary actions; format color used as a supporting cue.

Use glow sparingly for focus or primary emphasis. Avoid stacking multiple strong gradients, shadows, and textures in a single component.

### Typography and spacing

- Use a clean sans-serif for interface labels and help content; use a monospaced face for Markdown input and code.
- Preserve a clear hierarchy between page identity, panel headings, document headings, labels, and helper text.
- Use comfortable line height for long-form reading and avoid overly wide document text measures.
- Keep spacing consistent within toolbars, panels, and form groups. On compact screens, allow toolbar actions to wrap rather than shrink into unreadable controls.

## Component behavior and states

- **Buttons:** Provide default, hover, focus-visible, pressed, and disabled states. Keep labels visible for important actions; icons should support rather than replace them.
- **Editor toolbar:** Use concise labels and accessible names for insertion actions. Group related actions and preserve usable touch targets on mobile.
- **Preview editing:** Make edit mode visibly distinct and show the paste guidance only while editing is active.
- **Export choices:** Show selected format and theme with both shape/border or text treatment and color. Keep options grouped and labels associated with their controls.
- **Export progress:** Present a centered, readable status message and prevent accidental repeated export while the request is running.
- **Draft persistence:** The current app restores and saves the document draft in browser local storage. Do not imply account sync or cross-device persistence.
- **Errors and empty states:** State what happened and how the user can recover; avoid success-shaped fallbacks.

## Accessibility and usability requirements

- Maintain readable contrast for body text, muted text, borders, and focus indicators.
- Ensure all actions work with keyboard input and have visible focus styles.
- Keep dialog semantics, announce export progress to assistive technology, and preserve Escape dismissal.
- Associate export labels with inputs and expose selected states for format/theme choices.
- Respect safe-area insets for fixed mobile actions and keep important content clear of the action bar.
- Do not communicate status or selection through color alone.
- Support reduced-motion preferences for ambient and transition animations.
- Ensure zoom and narrow viewports do not clip controls or force horizontal page scrolling.

## Product boundaries

- This is a browser-based Markdown and document conversion workspace, not a full collaborative editor.
- Current saved drafts are local to the browser.
- The How to Use content describes manual copy/paste from AI chat tools; a browser extension is not required for the web app workflow.
- Table of Contents is not exposed as an export-panel control in the current UI.
- Preview appearance and exported document styling are separate concerns; do not assume the dark workspace theme is the desired print theme.

## Design acceptance checklist

- A first-time user can find where to paste or write and understand the next step.
- On wide screens, editor and preview are visible together; on phones, Write/Preview and Copy/Export remain easy to reach.
- A long document remains readable and scroll behavior is predictable.
- Equations, code, tables, images, and headings are distinguishable in the preview.
- The export panel clearly communicates output format, theme, options, and progress.
- Controls remain keyboard accessible, labeled, and legible without relying on color or texture.
- Texture references, if later adopted, improve surface character without compromising reading or export clarity.
