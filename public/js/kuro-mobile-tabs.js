"use strict";

(() => {
  const cards = document.querySelector(".cards");
  const container = document.querySelector(".container");

  if (!cards || !container) return;
  if (document.getElementById("kuroMobileTabs")) return;

  const sections = [
    { id: "free", label: "FREE", selector: ".card.free" },
    { id: "private", label: "PRIVATE", selector: ".card.private" },
    { id: "premium", label: "PREMIUM", selector: ".card.premium" }
  ];

  const tabs = document.createElement("nav");
  tabs.id = "kuroMobileTabs";
  tabs.className = "kuro-tabs";
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Избор на чат");

  const cardMap = new Map();

  for (const section of sections) {
    const card = cards.querySelector(section.selector);
    if (!card) return;

    cardMap.set(section.id, card);
  }

  for (const section of sections) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "kuro-tab";
    button.dataset.tab = section.id;
    button.id = "kuro-tab-" + section.id;
    button.textContent = section.label;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", "kuro-panel-" + section.id);
    button.setAttribute("aria-selected", "false");

    const card = cardMap.get(section.id);
    card.id = "kuro-panel-" + section.id;
    card.setAttribute("aria-labelledby", button.id);

    tabs.appendChild(button);
  }

  cards.before(tabs);

  const buttons = Array.from(tabs.querySelectorAll(".kuro-tab"));
  const mobile = window.matchMedia("(max-width: 800px)");

  function activate(id, focus = false) {
    if (!cardMap.has(id)) id = "free";

    for (const button of buttons) {
      const selected = button.dataset.tab === id;

      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    }

    for (const [key, card] of cardMap) {
      card.classList.toggle("kuro-active", key === id);
    }

    if (focus) {
      const activeButton = buttons.find(
        button => button.dataset.tab === id
      );
      activeButton?.focus();
    }
  }

  function syncLayout() {
    const isMobile = mobile.matches;

    cards.classList.toggle("kuro-tabs-ready", isMobile);

    for (const card of cardMap.values()) {
      if (isMobile) {
        card.setAttribute("role", "tabpanel");
      } else {
        card.removeAttribute("role");
      }
    }
  }

  tabs.addEventListener("click", event => {
    const button = event.target.closest("button[data-tab]");
    if (!button) return;

    activate(button.dataset.tab);
  });

  tabs.addEventListener("keydown", event => {
    const index = buttons.findIndex(
      button => button.getAttribute("aria-selected") === "true"
    );

    let next = index;

    if (event.key === "ArrowRight") next = (index + 1) % buttons.length;
    else if (event.key === "ArrowLeft") next = (index + buttons.length - 1) % buttons.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;
    else return;

    event.preventDefault();
    activate(buttons[next].dataset.tab, true);
  });

  activate("free");
  syncLayout();

  if (mobile.addEventListener) {
    mobile.addEventListener("change", syncLayout);
  } else {
    mobile.addListener(syncLayout);
  }
})();
