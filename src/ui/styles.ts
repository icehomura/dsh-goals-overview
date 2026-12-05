/**
 * Stylesheet of the floating ball. It lives inside a shadow root so host page
 * rules cannot leak in, and it reads the DeepSeek Harness theme variables with
 * dark, self-contained fallbacks for the standalone preview.
 */
export const OVERLAY_CSS: string = `
:host { all: initial; }

*, *::before, *::after { box-sizing: border-box; }

ul, ol { margin: 0; padding: 0; list-style: none; }

h1, h2, h3, p { margin: 0; }

.dgo-root {
  --dgo-surface: var(--dsw-alias-bg-layer-2, rgba(28, 29, 34, 0.97));
  --dgo-surface-hi: var(--dsw-alias-bg-layer-1, rgba(40, 41, 47, 0.98));
  --dgo-fg: var(--dsw-alias-label-primary, #ececf1);
  --dgo-fg-2: var(--dsw-alias-label-secondary, #a5a6b0);
  --dgo-fg-3: var(--dsw-alias-label-tertiary, #7b7c87);
  --dgo-line: var(--dsw-alias-border-l1, rgba(255, 255, 255, 0.1));
  --dgo-hover: var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, #808088 14%, transparent));
  --dgo-accent: var(--dsw-alias-state-business-primary, #3b82f6);
  --dgo-ok: var(--dsw-alias-state-success-primary, #3ecf8e);
  --dgo-warn: var(--dsw-alias-state-warning-primary, #e0a53a);
  --dgo-danger: var(--dsw-alias-state-error-primary, #ef5f68);
  --dgo-font: 400 13px/1.45 ui-sans-serif, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  --dgo-mono: 500 12.5px/1.2 ui-monospace, "SF Mono", "Cascadia Mono", Consolas, monospace;
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 2147483000;
  pointer-events: auto;
  font: var(--dgo-font);
  color: var(--dgo-fg);
  -webkit-font-smoothing: antialiased;
}

.dgo-ball {
  position: relative;
  width: 170px;
  height: 46px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--dgo-surface);
  border: 1px solid var(--dgo-line);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.34), 0 2px 6px rgba(0, 0, 0, 0.24);
  backdrop-filter: blur(18px) saturate(1.15);
  transition:
    width 0.34s cubic-bezier(0.22, 1, 0.36, 1),
    height 0.34s cubic-bezier(0.22, 1, 0.36, 1),
    border-radius 0.3s ease,
    box-shadow 0.2s ease,
    background 0.2s ease;
}

.dgo-ball[data-open='true'] {
  width: 364px;
  height: 544px;
  max-height: calc(100vh - 40px);
  border-radius: 20px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.48), 0 4px 14px rgba(0, 0, 0, 0.3);
}

/* A live resize must track the pointer without the morph transition. */
.dgo-ball[data-resizing='true'] { transition: none; }

/* Collapsed capsule */

.dgo-pill {
  position: absolute;
  inset: 0;
  user-select: none;
  -webkit-user-select: none;
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  height: 100%;
  padding: 0 12px 0 9px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: grab;
  opacity: 1;
  touch-action: none;
  transition: opacity 0.16s ease;
}

.dgo-pill:active { cursor: grabbing; }

.dgo-ball[data-open='true'] .dgo-pill { cursor: pointer; }

.dgo-ball[data-open='true'] .dgo-pill {
  opacity: 0;
  pointer-events: none;
}

.dgo-pill:focus-visible,
.dgo-collapse:focus-visible {
  outline: 2px solid var(--dgo-accent);
  outline-offset: 2px;
}

.dgo-status {
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--dgo-fg-3);
}

.dgo-status svg { display: block; }

.dgo-status[data-state='running'] { color: var(--dgo-ok); }
.dgo-status[data-state='running'] svg { animation: dgo-spin 1.05s linear infinite; }
.dgo-status[data-state='complete'] { color: var(--dgo-ok); }
.dgo-status[data-state='blocked'] { color: var(--dgo-danger); }

@keyframes dgo-spin {
  to { transform: rotate(360deg); }
}

.dgo-pillText {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
  line-height: 1.15;
}

.dgo-pillName {
  max-width: 108px;
  overflow: hidden;
  color: var(--dgo-fg-3);
  font-size: 10px;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.dgo-pillCount {
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}



/* Expanded card */

.dgo-card {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  opacity: 0;
  transform: scale(0.965);
  transform-origin: 92% 100%;
  pointer-events: none;
  transition: opacity 0.2s ease 0.04s, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1) 0.02s;
}

.dgo-ball[data-open='true'] .dgo-card {
  opacity: 1;
  transform: none;
  pointer-events: auto;
}

.dgo-head {
  display: grid;
  /* 1 : 2 : 1 — the search always keeps half of the header content, at any card width. */
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  padding: 12px 14px 8px;
  flex: none;
  cursor: grab;
  touch-action: none;
  /* Profile chrome is UI, not text: no accidental selection or copy. */
  user-select: none;
  -webkit-user-select: none;
}

.dgo-head:active { cursor: grabbing; }

.dgo-head .dgo-collapse { cursor: pointer; }

/* Edge and corner handles of the expanded card. */
.dgo-resize {
  position: absolute;
  z-index: 3;
  touch-action: none;
}

.dgo-resize[data-dir='n'],
.dgo-resize[data-dir='s'] {
  left: 12px;
  right: 12px;
  height: 7px;
}

.dgo-resize[data-dir='n'] { top: 0; cursor: ns-resize; }
.dgo-resize[data-dir='s'] { bottom: 0; cursor: ns-resize; }

.dgo-resize[data-dir='e'],
.dgo-resize[data-dir='w'] {
  top: 12px;
  bottom: 12px;
  width: 7px;
}

.dgo-resize[data-dir='e'] { right: 0; cursor: ew-resize; }
.dgo-resize[data-dir='w'] { left: 0; cursor: ew-resize; }

.dgo-resize[data-dir='nw'] { top: 0; left: 0; width: 14px; height: 14px; cursor: nwse-resize; }
.dgo-resize[data-dir='ne'] { top: 0; right: 0; width: 14px; height: 14px; cursor: nesw-resize; }
.dgo-resize[data-dir='sw'] { bottom: 0; left: 0; width: 14px; height: 14px; cursor: nesw-resize; }
.dgo-resize[data-dir='se'] { bottom: 0; right: 0; width: 14px; height: 14px; cursor: nwse-resize; }

.dgo-resize:hover {
  background: color-mix(in srgb, var(--dgo-accent) 22%, transparent);
  border-radius: 2px;
}

.dgo-headLeft {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.dgo-headText {
  flex: 1;
  min-width: 0;
}

.dgo-headActions {
  display: flex;
  align-items: center;
  justify-self: end;
  gap: 4px;
}

.dgo-profileRow {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.dgo-profile {
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dgo-meta {
  margin-top: 2px;
  color: var(--dgo-fg-2);
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dgo-collapse {
  flex: none;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--dgo-fg-2);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.dgo-collapse:hover { background: var(--dgo-hover); color: var(--dgo-fg); }

.dgo-stats {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 5px;
  padding: 0 14px 10px;
  flex: none;
  user-select: none;
  -webkit-user-select: none;
}

.dgo-stat {
  user-select: none;
  -webkit-user-select: none;
}

.dgo-stat {
  padding: 7px 7px;
  border: 1px solid var(--dgo-line);
  border-radius: 11px;
  background: color-mix(in srgb, var(--dgo-fg) 5%, transparent);
}

.dgo-statValue {
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.dgo-statValue[data-tone='total'] { color: var(--dgo-fg); }
.dgo-statValue[data-tone='running'] { color: var(--dgo-ok); }
.dgo-statValue[data-tone='queued'] { color: var(--dgo-accent); }
.dgo-statValue[data-tone='blocked'] { color: var(--dgo-danger); }
.dgo-statValue[data-tone='completed'] { color: var(--dgo-fg-2); }
.dgo-statValue[data-tone='archived'] { color: var(--dgo-fg-3); }

.dgo-statLabel {
  margin-top: 1px;
  color: var(--dgo-fg-3);
  font-size: 9.5px;
  letter-spacing: 0.02em;
  white-space: nowrap;
}

.dgo-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0 8px 8px;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--dgo-fg) 22%, transparent) transparent;
}

.dgo-list::-webkit-scrollbar { width: 6px; }
.dgo-list::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--dgo-fg) 20%, transparent);
  border-radius: 999px;
}

.dgo-section + .dgo-section { margin-top: 4px; }

.dgo-sectionHead {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 7px 2px;
  color: var(--dgo-fg-3);
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.dgo-sectionCount {
  font-variant-numeric: tabular-nums;
  color: var(--dgo-fg-2);
}

.dgo-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 8px;
  border-radius: 10px;
  transition: background 0.14s ease;
}

.dgo-row:hover { background: var(--dgo-hover); }

.dgo-dot {
  flex: none;
  width: 6px;
  height: 6px;
  margin-top: 6px;
  border-radius: 50%;
  background: var(--dgo-fg-3);
}

.dgo-dot[data-phase='active'] {
  background: var(--dgo-ok);
  box-shadow: 0 0 0 3px rgba(62, 207, 142, 0.14);
}

.dgo-dot[data-phase='blocked'] { background: var(--dgo-danger); }
.dgo-dot[data-phase='complete'] { background: var(--dgo-fg-3); }

.dgo-rowBody { flex: 1; min-width: 0; }

.dgo-objective {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  color: var(--dgo-fg);
  font-size: 12.5px;
  line-height: 1.4;
  word-break: break-word;
}

.dgo-objective[data-empty='true'] { color: var(--dgo-fg-3); font-style: italic; }
.dgo-objective[data-done='true'] { color: var(--dgo-fg-2); }

.dgo-goalLink {
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.dgo-goalLink:hover .dgo-goalText,
.dgo-goalLink:hover {
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, var(--dgo-fg-3) 55%, transparent);
  text-underline-offset: 2px;
}

.dgo-goalLink:focus-visible {
  outline: 2px solid var(--dgo-accent);
  outline-offset: 2px;
  border-radius: 4px;
}

.dgo-rowMeta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 3px;
  color: var(--dgo-fg-3);
  font-size: 10.5px;
  min-width: 0;
}

.dgo-project {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.dgo-sep { flex: none; opacity: 0.5; }

.dgo-rounds { flex: none; font-variant-numeric: tabular-nums; }

.dgo-pillTag {
  flex: none;
  padding: 0 5px;
  border: 1px solid currentColor;
  border-radius: 999px;
  font-size: 9.5px;
  line-height: 1.5;
  color: var(--dgo-danger);
  opacity: 0.85;
}

.dgo-rowSide {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  padding-top: 1px;
}

/* Completed rows keep the time column on the right, with the actions beneath it. */
.dgo-rowSide .dgo-actions {
  margin-left: 0;
  margin-top: 2px;
}

.dgo-timer {
  flex: none;
  color: var(--dgo-fg-2);
  font: var(--dgo-mono);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.dgo-timer[data-tone='completed'] { color: var(--dgo-fg-2); }

.dgo-sideDate {
  color: var(--dgo-fg-3);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.dgo-timer[data-running='true'] { color: var(--dgo-ok); }

.dgo-actions {
  display: flex;
  flex: none;
  gap: 2px;
  margin-left: 2px;
  opacity: 0.45;
  transition: opacity 0.14s ease;
}

.dgo-row:hover .dgo-actions,
.dgo-actions:focus-within {
  opacity: 1;
}

.dgo-iconButton {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--dgo-fg-3);
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease;
}

.dgo-iconButton:hover {
  background: var(--dgo-hover);
  color: var(--dgo-fg);
}

.dgo-iconButton:focus-visible {
  outline: 2px solid var(--dgo-accent);
  outline-offset: 1px;
}

.dgo-iconButton[data-copied='true'] { color: var(--dgo-ok); }

.dgo-sectionAction {
  margin-left: auto;
  padding: 0 2px;
  border: 0;
  background: none;
  color: var(--dgo-fg-3);
  font: inherit;
  font-size: 10px;
  cursor: pointer;
  transition: color 0.14s ease;
}

.dgo-sectionAction:hover { color: var(--dgo-fg); }
.dgo-sectionAction:focus-visible { outline: 2px solid var(--dgo-accent); outline-offset: 1px; border-radius: 4px; }

.dgo-empty {
  padding: 28px 12px;
  color: var(--dgo-fg-3);
  font-size: 12px;
  text-align: center;
}

.dgo-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: none;
  padding: 8px 14px;
  border-top: 1px solid var(--dgo-line);
  color: var(--dgo-fg-3);
  font-size: 10px;
}

.dgo-footTotal {
  flex: none;
  font-variant-numeric: tabular-nums;
  color: var(--dgo-fg-2);
}

/* Settings modal, rendered inside the card area. */
.dgo-modalLayer {
  position: absolute;
  inset: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  background: rgba(0, 0, 0, 0.32);
  border-radius: inherit;
}

.dgo-modal {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  max-height: 100%;
  padding: 12px;
  border: 1px solid var(--dgo-line);
  border-radius: 14px;
  background: var(--dgo-surface-hi, var(--dgo-surface));
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.28);
  overflow: auto;
}

.dgo-modalHead {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.dgo-modalTitle {
  font-size: 13px;
  font-weight: 600;
}

.dgo-search {
  display: flex;
  flex: 1.2;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 6px 8px;
  border: 1px solid var(--dgo-line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--dgo-fg) 5%, transparent);
  color: var(--dgo-fg-3);
}

.dgo-searchInline {
  /* No intrinsic width: the grid track owns the size, so it scales with the card. */
  width: 100%;
  min-width: 0;
  gap: 5px;
  margin: 0;
  padding: 4px 7px;
}

.dgo-searchInline input { font-size: 11.5px; }

.dgo-search:focus-within {
  border-color: color-mix(in srgb, var(--dgo-accent) 55%, var(--dgo-line));
}

.dgo-search input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--dgo-fg);
  font: inherit;
  font-size: 12px;
  user-select: text;
  -webkit-user-select: text;
}

.dgo-search input::placeholder { color: var(--dgo-fg-3); }
.dgo-search input::-webkit-search-cancel-button { display: none; }

.dgo-searchClear {
  flex: none;
  padding: 0 2px;
  border: 0;
  background: none;
  color: var(--dgo-fg-3);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
}

.dgo-searchClear:hover { color: var(--dgo-fg); }

.dgo-switch {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 2px 0;
  border: 0;
  background: none;
  color: var(--dgo-fg-2);
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.dgo-switch:focus-visible {
  outline: 2px solid var(--dgo-accent);
  outline-offset: 2px;
  border-radius: 6px;
}

.dgo-switchTrack {
  position: relative;
  flex: none;
  width: 30px;
  height: 18px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dgo-fg) 18%, transparent);
  transition: background 0.16s ease;
}

.dgo-switchTrack[data-on='true'] { background: var(--dgo-accent); }

.dgo-switchThumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transition: transform 0.16s ease;
}

.dgo-switchTrack[data-on='true'] .dgo-switchThumb { transform: translateX(12px); }

@media (max-width: 480px) {
  .dgo-ball[data-open='true'] { max-width: calc(100vw - 24px); }
}

@media (hover: none) {
  .dgo-actions { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .dgo-ball, .dgo-pill, .dgo-card, .dgo-row, .dgo-collapse {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
  .dgo-status[data-state='running'] svg { animation: none; }
}
`
