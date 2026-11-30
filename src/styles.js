export const STYLES = `
:host { display:block; height:100%; overflow:hidden; }
.root { --bg:#ffffff; --fg:#1f2a37; --muted:#64748b; --line:#e2e8f0; --soft:#f8fafc; --accent:#0f766e; --accent-fg:#fff;
  --ok-bg:#dcfce7; --ok-fg:#166534; --warn-bg:#fef3c7; --warn-fg:#92400e; --fail-bg:#fee2e2; --fail-fg:#991b1b; --hl:#ecfeff;
  box-sizing:border-box; height:100%; overflow-y:auto; overscroll-behavior:contain; container-type:inline-size; padding:12px 14px 8px; position:relative; background:var(--bg); color:var(--fg);
  font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif; }
.root.dark { --bg:#111827; --fg:#e5e7eb; --muted:#9ca3af; --line:#374151; --soft:#1f2937; --accent:#14b8a6; --accent-fg:#042f2e;
  --ok-bg:#064e3b; --ok-fg:#bbf7d0; --warn-bg:#78350f; --warn-fg:#fde68a; --fail-bg:#7f1d1d; --fail-fg:#fecaca; --hl:#134e4a; }
*, *::before, *::after { box-sizing:border-box; }
header { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; }
h1 { font-size:15px; margin:0; font-weight:650; }
h2 { font-size:16px; margin:0 0 6px; }
h3 { font-size:11px; margin:14px 0 6px; color:var(--muted); text-transform:uppercase; letter-spacing:.05em; font-weight:600; }
.lang { display:inline-flex; border:1px solid var(--line); border-radius:8px; overflow:hidden; }
.lang button { border:0; border-radius:0; padding:3px 9px; font-size:11px; font-weight:600; background:transparent; color:var(--muted); }
.lang button.on { background:var(--accent); color:var(--accent-fg); }
button { font:inherit; font-size:12px; padding:5px 12px; border-radius:7px; border:1px solid var(--line); background:var(--soft);
  color:var(--fg); cursor:pointer; transition:all .15s ease; }
button:hover { filter:brightness(.96); }
button:focus-visible, select:focus-visible, textarea:focus-visible { outline:2px solid var(--accent); outline-offset:1px; }
button.primary { background:var(--accent); color:var(--accent-fg); border-color:var(--accent); }
button.sm { padding:2px 9px; font-size:11px; }
button.icon { padding:1px 7px; font-size:13px; line-height:1.3; }
button.icon.xs { padding:0 4px; font-size:11px; border-color:transparent; background:transparent; color:var(--muted); }
.switch { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px; }
.chip { border-radius:999px; padding:2px 10px; font-size:11px; }
.chip.on { background:var(--accent); color:var(--accent-fg); border-color:var(--accent); }
.chip.static { display:inline-block; border:1px solid var(--line); color:var(--muted); }
.top { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px; }
.top .icon { margin-left:auto; }
.badge { display:inline-block; padding:4px 10px; border-radius:999px; font-weight:600; font-size:12px; }
.badge.ok { background:var(--ok-bg); color:var(--ok-fg); }
.badge.warn { background:var(--warn-bg); color:var(--warn-fg); }
.badge.fail { background:var(--fail-bg); color:var(--fail-fg); }
section { margin-top:4px; }
.head { padding:10px 12px; border:1px solid var(--line); border-radius:10px; background:var(--soft); }
dl.grid { display:grid; grid-template-columns:max-content 1fr; gap:3px 12px; margin:0; }
dt { color:var(--muted); } dd { margin:0; }
.mono { font-family:ui-monospace,SFMono-Regular,Menlo,monospace; font-size:12px; }
.summary { margin-top:8px; padding:8px 10px; border-left:3px solid var(--accent); background:var(--soft); border-radius:0 8px 8px 0; }
.summary .lbl { font-size:11px; color:var(--muted); font-weight:600; }
.summary .ai { font-weight:400; font-style:italic; margin-left:4px; }
.summary p { margin:4px 0 0; }
.hint { padding:8px 10px; border-radius:8px; background:var(--warn-bg); color:var(--warn-fg); }
.muted { color:var(--muted); } .small { font-size:11px; word-break:break-all; }
a { color:var(--accent); }
.idle { padding:40px 0; text-align:center; color:var(--muted); }
.error { color:var(--fail-fg); background:var(--fail-bg); padding:6px 10px; border-radius:8px; }
.errorbox { display:flex; align-items:center; gap:8px; justify-content:space-between; padding:8px 10px; border-radius:8px; background:var(--fail-bg); color:var(--fail-fg); margin-top:10px; }
.tablewrap { overflow-x:auto; border:1px solid var(--line); border-radius:8px; }
table { border-collapse:collapse; width:100%; font-size:12px; }
th, td { text-align:left; padding:5px 8px; border-bottom:1px solid var(--line); white-space:nowrap; }
th { font-weight:600; color:var(--muted); background:var(--soft); }
tr:last-child td { border-bottom:0; }
tr.hl td { background:var(--hl); }
.st { padding:1px 7px; border-radius:999px; font-size:11px; background:var(--soft); border:1px solid var(--line); }
.st-Open { background:var(--warn-bg); color:var(--warn-fg); border-color:transparent; }
.st-Inbehandeling { background:var(--hl); border-color:transparent; }
.st-Afgerond { background:var(--ok-bg); color:var(--ok-fg); border-color:transparent; }
.notes { white-space:pre-wrap; margin:0; }
.actions { display:flex; gap:8px; flex-wrap:wrap; }
.form { display:grid; gap:8px; padding:10px; border:1px solid var(--line); border-radius:10px; background:var(--soft); }
.form label { display:grid; gap:3px; font-size:11px; color:var(--muted); font-weight:600; }
select, textarea { font:inherit; font-size:13px; padding:5px 7px; border:1px solid var(--line); border-radius:7px; background:var(--bg); color:var(--fg); width:100%; }
textarea { resize:vertical; }
.banner { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px; margin-bottom:10px;
  border-radius:8px; background:var(--warn-bg); color:var(--warn-fg); font-weight:600; }
.toast { position:sticky; bottom:22px; margin-top:12px; padding:7px 12px; border-radius:8px; background:var(--ok-bg); color:var(--ok-fg); font-weight:600; }
.toast.err { background:var(--fail-bg); color:var(--fail-fg); }
footer { margin-top:16px; text-align:right; font-size:10px; color:var(--muted); }
.cols { display:block; }
@container (min-width: 620px) {
  .cols.two { display:grid; grid-template-columns:minmax(240px, 2fr) minmax(320px, 3fr); gap:18px; align-items:start; }
  .cols.two > .col:last-child > section:first-child h3 { margin-top:0; }
}
`;
