"use strict";

(() => {
  if (document.getElementById("kuroCyberBackground")) return;

  const background = document.createElement("div");
  background.id = "kuroCyberBackground";
  background.setAttribute("aria-hidden", "true");

  background.innerHTML = `
    <canvas id="kuroMatrixCanvas"></canvas>
    <div class="kuro-cyber-grid"></div>
    <div class="kuro-cyber-aura red"></div>
    <div class="kuro-cyber-aura purple"></div>
  `;

  document.body.prepend(background);

  const button = document.createElement("button");
  button.id = "kuroFxToggle";
  button.type = "button";

  document.body.appendChild(button);

  const canvas = document.getElementById("kuroMatrixCanvas");
  const ctx = canvas.getContext("2d");

  if (!ctx) return;

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  const mobile = window.matchMedia("(max-width: 750px)");

  const glyphs = "01ABCDEFKURVAULTTOPSEC";
  let columns = [];
  let width = 0;
  let height = 0;
  let frameId = 0;
  let lastFrame = 0;

  let enabled = !reducedMotion.matches;

  try {
    const saved = localStorage.getItem("kuro_admin_fx");
    if (saved !== null) {
      enabled = saved === "on";
    }
  } catch {}

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    width = window.innerWidth;
    height = window.innerHeight;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const fontSize = mobile.matches ? 20 : 15;
    const count = Math.ceil(width / fontSize);

    columns = Array.from({ length: count }, (_, i) => ({
      x: i * fontSize,
      y: Math.random() * height,
      speed: .6 + Math.random() * 1.2,
      size: fontSize
    }));
  }

  function draw(timestamp) {
    if (!enabled) return;

    if (timestamp - lastFrame > (mobile.matches ? 80 : 40)) {
      lastFrame = timestamp;

      ctx.clearRect(0, 0, width, height);

      columns.forEach((column, index) => {
        column.y += column.speed * column.size * .3;

        if (column.y > height + 40) {
          column.y = -Math.random() * 200;
        }

        const character = glyphs[
          Math.floor(Math.random() * glyphs.length)
        ];

        ctx.font = `700 ${column.size}px monospace`;

        ctx.fillStyle = index % 2
          ? "rgba(255, 23, 79, .7)"
          : "rgba(168, 85, 247, .75)";

        ctx.shadowBlur = 12;
        ctx.shadowColor = index % 2
          ? "#ff174f"
          : "#a855f7";

        ctx.fillText(character, column.x, column.y);
      });

      ctx.shadowBlur = 0;
    }

    frameId = requestAnimationFrame(draw);
  }

  function update() {
    document.body.classList.toggle("kuro-fx-off", !enabled);
    button.textContent = enabled ? "FX ON" : "FX OFF";
    button.setAttribute("aria-pressed", String(enabled));

    cancelAnimationFrame(frameId);
    ctx.clearRect(0, 0, width, height);

    if (enabled) {
      lastFrame = 0;
      frameId = requestAnimationFrame(draw);
    }
  }

  button.addEventListener("click", () => {
    enabled = !enabled;

    try {
      localStorage.setItem(
        "kuro_admin_fx",
        enabled ? "on" : "off"
      );
    } catch {}

    update();
  });

  window.addEventListener("resize", resize);

  resize();
  update();
})();
