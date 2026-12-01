// Single source of truth for the bar's styling.
// Exposed as a string so the content script can inline it into a shadow root
// without a fetch(), which page CSP can block.
var BAR_CSS = `
:host, :root {
  --ink: #ECEAE6;
  --ink-dim: #B4AFA6;
  --ink-faint: #948F86;
  --panel: rgba(38, 37, 35, 0.86);
  --edge: rgba(255, 255, 255, 0.09);
  --rule: rgba(255, 255, 255, 0.07);
  --sel: rgba(255, 255, 255, 0.075);
  --chip: rgba(255, 255, 255, 0.08);
  --scrim: rgba(0, 0, 0, 0.44);
  --lift: 0 32px 80px rgba(0, 0, 0, 0.55), 0 2px 8px rgba(0, 0, 0, 0.3);
  --inner: inset 0 1px 0 rgba(255, 255, 255, 0.06);
  --ease: cubic-bezier(0.16, 1, 0.3, 1);
  --mono: 'SF Mono', ui-monospace, 'JetBrains Mono', monospace;
  --sans: 'SF Pro Text', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif;
}

@media (prefers-color-scheme: light) {
  :host, :root {
    --ink: #1F1E1C;
    --ink-dim: #5A564F;
    --ink-faint: #6E6A63;
    --panel: rgba(252, 251, 249, 0.86);
    --edge: rgba(0, 0, 0, 0.09);
    --rule: rgba(0, 0, 0, 0.07);
    --sel: rgba(0, 0, 0, 0.055);
    --chip: rgba(0, 0, 0, 0.06);
    --scrim: rgba(40, 37, 32, 0.2);
    --lift: 0 32px 80px rgba(0, 0, 0, 0.16), 0 2px 8px rgba(0, 0, 0, 0.05);
    --inner: inset 0 1px 0 rgba(255, 255, 255, 0.8);
  }
}

.arc * { margin: 0; padding: 0; box-sizing: border-box; }

.scrim {
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  display: none;
  align-items: flex-start;
  justify-content: center;
  padding-top: 12vh;
  background: var(--scrim);
  backdrop-filter: blur(3px);
  -webkit-backdrop-filter: blur(3px);
  opacity: 0;
  transition: opacity 160ms var(--ease);
}

.scrim.open { opacity: 1; }

.arc {
  width: 640px;
  max-width: calc(100vw - 32px);
  font-family: var(--sans);
  color: var(--ink);
  background: var(--panel);
  backdrop-filter: blur(48px) saturate(180%);
  -webkit-backdrop-filter: blur(48px) saturate(180%);
  border: 1px solid var(--edge);
  border-radius: 18px;
  box-shadow: var(--lift), var(--inner);
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
  transform: translateY(-10px) scale(0.98);
  transition: transform 220ms var(--ease);
}

.scrim.open .arc { transform: none; }

.arc.embedded {
  width: 100%;
  max-width: none;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  transform: none;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  background: none;
  display: flex;
  flex-direction: column;
}

/* Bounds the embedded variant, used by the settings walkthrough, so the
   field and footer legend stay on screen. */
.arc.embedded .list { max-height: 312px; }

/* ---- search field ---- */

.field {
  display: flex;
  align-items: center;
  gap: 14px;
  height: 66px;
  padding: 0 22px;
  flex: none;
}

.input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: 0;
  background: none;
  font: inherit;
  font-size: 18px;
  letter-spacing: -0.015em;
  color: var(--ink);
}

.input::placeholder { color: var(--ink-faint); }

.dismiss {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--ink-dim);
  cursor: pointer;
  transition: background 140ms var(--ease), color 140ms var(--ease);
}

.dismiss:hover { background: var(--chip); color: var(--ink); }
.dismiss:focus-visible { outline: 2px solid var(--ink-dim); outline-offset: 1px; }

/* ---- filter tabs ---- */

.tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 16px 14px;
  border-bottom: 1px solid var(--rule);
  flex: none;
}

.tab {
  font: inherit;
  font-size: 14.5px;
  letter-spacing: -0.01em;
  color: var(--ink-dim);
  background: none;
  border: 0;
  border-radius: 9px;
  padding: 7px 13px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 140ms var(--ease), color 140ms var(--ease);
}

.tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.tab:hover { color: var(--ink); }
.tab.on { background: var(--chip); color: var(--ink); }
.tab:focus-visible { outline: 2px solid var(--ink-dim); outline-offset: 1px; }

/* The section number is a reference, not a control: quiet until its tab is
   active, and never competing with the label beside it. */
.tabkey {
  min-width: 17px;
  height: 17px;
  font-size: 9.5px;
  border-radius: 5px;
  background: none;
  border-color: transparent;
  box-shadow: none;
  color: var(--ink-faint);
  opacity: 0.75;
}

.tab.on .tabkey {
  background: var(--panel);
  border-color: var(--edge);
  color: var(--ink-dim);
  opacity: 1;
}

/* ---- results ---- */

.list {
  max-height: 420px;
  overflow-y: auto;
  padding: 8px;
  flex: 1;
  scrollbar-width: thin;
  scrollbar-color: var(--chip) transparent;
}

.list::-webkit-scrollbar { width: 10px; }
.list::-webkit-scrollbar-thumb {
  background: var(--chip);
  border-radius: 99px;
  border: 3px solid transparent;
  background-clip: content-box;
}

.group {
  font-size: 12.5px;
  letter-spacing: -0.005em;
  color: var(--ink-faint);
  padding: 14px 14px 6px;
}

.group:first-child { padding-top: 6px; }

.row {
  display: flex;
  align-items: center;
  gap: 14px;
  height: 52px;
  padding: 0 14px;
  border-radius: 11px;
  cursor: default;
  opacity: 0;
  transform: translateY(5px);
  animation: arc-enter 200ms var(--ease) forwards;
  animation-delay: calc(var(--i) * 16ms);
}

.row.on { background: var(--sel); }
.row > svg { flex: none; color: var(--ink-dim); }
.row.on > svg { color: var(--ink); }

.text {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.title {
  font-size: 15.5px;
  letter-spacing: -0.012em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 1;
  min-width: 0;
}

.sub {
  font-size: 14px;
  color: var(--ink-faint);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 2;
  min-width: 0;
}

.go {
  flex: none;
  display: none;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 22px;
  border-radius: 5px;
  background: var(--chip);
  color: var(--ink-dim);
  font-size: 11px;
}

.row.on .go { display: flex; }

.empty {
  padding: 40px 20px;
  text-align: center;
  font-size: 14px;
  color: var(--ink-faint);
}

/* ---- footer legend ---- */

.legend {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 0 18px;
  height: 52px;
  border-top: 1px solid var(--rule);
  font-size: 12px;
  color: var(--ink-faint);
  flex: none;
}

.legend .gap { flex: 1; }

.hint {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.lab { color: var(--ink-faint); }

kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  min-width: 21px;
  height: 21px;
  padding: 0 5px;
  font-family: var(--mono);
  font-size: 10.5px;
  line-height: 1;
  color: var(--ink-dim);
  background: var(--chip);
  border: 1px solid var(--edge);
  border-radius: 6px;
  box-shadow: 0 1px 0 rgba(0, 0, 0, 0.14);
}

/* Settings is the one actionable item down here, so it reads as a control
   while the rest stay as reference. */
.legend button {
  font: inherit;
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--ink-dim);
  background: none;
  border: 1px solid transparent;
  border-radius: 8px;
  padding: 5px 8px 5px 10px;
  cursor: pointer;
  transition: color 140ms var(--ease), background 140ms var(--ease),
    border-color 140ms var(--ease);
}

.legend button:hover {
  color: var(--ink);
  background: var(--sel);
  border-color: var(--edge);
}

.legend button:hover .lab { color: var(--ink); }
.legend button:active { transform: scale(0.98); }
.legend button:focus-visible { outline: 2px solid var(--ink-dim); outline-offset: 2px; }

@keyframes arc-enter { to { opacity: 1; transform: none; } }

@media (prefers-reduced-motion: reduce) {
  .scrim, .arc, .tab, .dismiss { transition: none; }
  .row { animation: none; opacity: 1; transform: none; }
}

@media (max-width: 680px) {
  .tabs { overflow-x: auto; }
  .tabkey { display: none; }
  .hint:nth-of-type(n+3) { display: none; }
}
`
