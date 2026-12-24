#!/usr/bin/env bash
set -euo pipefail

echo "DARKWEBARMY PRO UI UPGRADE"

if [ ! -f public/index.html ]; then
  echo "ERROR: public/index.html not found"
  echo "Run this script from your project root."
  exit 1
fi

mkdir -p public/css

cp public/index.html "public/index.html.backup.$(date +%Y%m%d%H%M%S)"

cat > public/css/darkwebarmy-pro.css <<'CSS'
/* DARKWEBARMY PRO UI */

:root {
  --red: #ff174f;
  --blue: #00c8ff;
  --green: #00ffae;
  --purple: #a855f7;
  --panel-bg: rgba(5, 8, 22, 0.88);
  --panel-border: rgba(0, 200, 255, 0.35);
}

body {
  color: #f5f7ff;
}

/* Main option panels */
:is(
  .option,
  .option-card,
  .login-card,
  .auth-card,
  .panel,
  .card,
  #kuroSingleKeyBox,
  #kuroDemoBox,
  #kuroCertThirdBox
) {
  background: var(--panel-bg);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  border: 1px solid var(--panel-border);
  border-radius: 12px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
  position: relative;
  z-index: 10;
}

/* Inputs */
:is(input, textarea, select):not([type="checkbox"]):not([type="radio"]) {
  background: rgba(6, 16, 18, 0.9);
  color: #f8fafc;
  border: 1px solid rgba(148, 163, 184, 0.4);
  border-radius: 8px;
  outline: none;
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

:is(input, textarea, select):focus {
  border-color: var(--blue);
  box-shadow: 0 0 0 2px rgba(0, 200, 255, 0.25);
}

/* Buttons */
button,
.btn {
  border-radius: 8px;
  font-weight: 800;
  letter-spacing: 0.03em;
  transition: transform 0.12s ease, filter 0.15s ease, box-shadow 0.15s ease;
}

button:hover:not(:disabled),
.btn:hover {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

button:active:not(:disabled),
.btn:active {
  transform: translateY(0);
}

/* Mobile polish */
@media (max-width: 768px) {
  #kuroFriendBar,
  #kuroVipBanner {
    left: 6px !important;
    right: 6px !important;
    font-size: 11px !important;
  }

  #kuroCertThirdBox {
    width: 95vw !important;
    padding: 12px !important;
  }
}
CSS

node -e '
const fs = require("fs");
const p = "public/index.html";
let html = fs.readFileSync(p, "utf8");
const linkTag = `<link rel="stylesheet" href="/css/darkwebarmy-pro.css">`;

if (!html.includes("/css/darkwebarmy-pro.css")) {
  if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, `  ${linkTag}\n</head>`);
  } else {
    html = `${linkTag}\n${html}`;
  }
  fs.writeFileSync(p, html);
  console.log("Linked /css/darkwebarmy-pro.css in public/index.html");
} else {
  console.log("/css/darkwebarmy-pro.css already linked");
}
'

echo "DONE: DARKWEBARMY PRO UI UPGRADE"
