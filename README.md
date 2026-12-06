# PDFWiz

PDFWiz is a static, browser-based PDF page and artwork resizer. This project is the split-file edition of the latest single-file PDFWiz. It uses the same editor, controls, animations, Sonic Arcade sounds, wallpaper, and bundled PDF libraries.

## Project layout

- `index.html` contains the editor and dialog markup.
- `assets/js/state.js` defines the shared state and DOM references.
- `assets/js/feedback.js` contains loading messages, notifications, and synthesized Sonic Arcade sounds.
- `assets/js/pdf-io.js` opens, previews, and exports PDFs.
- `assets/js/editor.js` contains page geometry, thumbnails, selection rendering, and undo.
- `assets/js/controls.js` binds keyboard, pointer, and toolbar actions.
- `assets/js/startup.js` boots the app and loads the bundled libraries after the first paint.
- `assets/css/` contains the workspace styles, themes, fonts, and feedback styles.
- `assets/images/` contains the logo, favicon source, and Crimson wallpaper.
- `assets/fonts/` contains the local WOFF2 fonts.
- `assets/vendor/` contains the pinned libraries, PDF worker, generated Tailwind CSS, and third-party notices.

The deferred scripts in `index.html` run in the order listed above and share the existing editor state. Keep that order when moving or renaming files. Edit the readable CSS in `assets/css/` for visual changes.


