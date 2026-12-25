"use strict";

(() => {
  function init() {
    if (document.getElementById("kuroFullscreenBtn")) return;

    const chat = document.querySelector(
      ".kuro-centered-chat"
    );

    if (!chat) {
      console.warn("KUROTOVCA: Chat container not found.");
      return;
    }

    let controls = document.getElementById("kuroChatControls");

    if (!controls) {
      controls = document.createElement("div");
      controls.id = "kuroChatControls";
      controls.className = "kuro-chat-controls";
      chat.prepend(controls);
    }

    const button = document.createElement("button");
    button.id = "kuroFullscreenBtn";
    button.type = "button";
    button.className = "kuro-fullscreen-btn";
    button.textContent = "⛶ ЦЯЛ ЕКРАН";

    const status = document.createElement("span");
    status.className = "kuro-fullscreen-status";
    status.setAttribute("role", "status");

    controls.append(button, status);

    const currentFullscreen = () =>
      document.fullscreenElement ||
      document.webkitFullscreenElement;

    function sync() {
      const active = currentFullscreen() === chat;
      button.textContent = active
        ? "↙ ИЗХОД ОТ ЦЯЛ ЕКРАН"
        : "⛶ ЦЯЛ ЕКРАН";

      button.setAttribute("aria-pressed", String(active));
    }

    button.addEventListener("click", async () => {
      status.textContent = "";

      try {
        if (currentFullscreen()) {
          if (document.exitFullscreen) {
            await document.exitFullscreen();
          } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
          }
        } else if (chat.requestFullscreen) {
          await chat.requestFullscreen();
        } else if (chat.webkitRequestFullscreen) {
          chat.webkitRequestFullscreen();
        } else {
          status.textContent =
            "Този браузър не поддържа Fullscreen.";
        }
      } catch {
        status.textContent =
          "Fullscreen е отказан от браузъра.";
      }

      sync();
    });

    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);

    sync();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, {
      once: true
    });
  } else {
    init();
  }
})();
