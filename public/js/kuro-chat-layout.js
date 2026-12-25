"use strict";

(() => {
  function init() {
    if (document.getElementById("kuroChatControls")) return;

    const selectors = [
      "#chat",
      "#chatApp",
      "#chatContainer",
      ".chat-container",
      ".chat-layout",
      ".chat-shell",
      ".chat-app",
      ".chat-wrapper"
    ];

    let chat = null;

    for (const selector of selectors) {
      const candidate = document.querySelector(selector);

      if (candidate) {
        chat = candidate;
        break;
      }
    }

    if (!chat) {
      console.warn(
        "KUROTOVCA: Chat container not found. No changes applied."
      );
      return;
    }

    document.body.classList.add("kuro-chat-layout");
    chat.classList.add("kuro-centered-chat");

    const controls = document.createElement("div");
    controls.id = "kuroChatControls";
    controls.className = "kuro-chat-controls";

    const expand = document.createElement("button");
    expand.type = "button";
    expand.textContent = "РАЗШИРИ";
    expand.setAttribute("aria-pressed", "false");

    const compact = document.createElement("button");
    compact.type = "button";
    compact.textContent = "НАМАЛИ";

    controls.append(expand, compact);
    chat.prepend(controls);

    expand.addEventListener("click", () => {
      chat.classList.add("kuro-expanded");
      expand.setAttribute("aria-pressed", "true");
    });

    compact.addEventListener("click", () => {
      chat.classList.remove("kuro-expanded");
      expand.setAttribute("aria-pressed", "false");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, {
      once: true
    });
  } else {
    init();
  }
})();
