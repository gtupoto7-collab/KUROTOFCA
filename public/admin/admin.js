"use strict";

(() => {
  const $ = id => document.getElementById(id);

  const names = [
    "ADMIRALERROR","LINUXKILLER","MEGATRON","KRAKEN",
    "WAFFENSS","GESTAPO","SECRET","KUROTOFCA",
    "KUROTOVCA","MARAUDER","AKUSAMORAIDJAK",
    "QUANTIUM","MALIHERA","MAJINO","ZIGFRIT",
    "MUSOLINI","GRENADIRSKI","PANZER1",
    "PANZER2","PANZER 3"
  ];

  const rooms = [];

  for (let i = 1; i <= 20; i++) {
    rooms.push({
      id: `ROOM-${String(i).padStart(2,"0")}`,
      name: names[i - 1],
      type: "ROOM"
    });
  }

  for (let i = 1; i <= 14; i++) {
    rooms.push({
      id: `VAULT-${String(i).padStart(2,"0")}`,
      name: "SECRET VAULT",
      type: "VAULT"
    });
  }

  for (let i = 1; i <= 15; i++) {
    rooms.push({
      id: `TOPSEC-${String(i).padStart(2,"0")}`,
      name: "TOP SECRET",
      type: "TOPSEC"
    });
  }

  const titles = {
    dashboard: "COMMAND DASHBOARD",
    rooms: "ROOM MANAGER",
    access: "ACCESS MANAGER",
    payments: "PAYMENT CENTER",
    security: "SECURITY CENTER",
    design: "DESIGN STUDIO",
    system: "SYSTEM MONITOR"
  };

  function showView(id) {
    if (!titles[id]) return;

    document.querySelectorAll(".view").forEach(el => {
      el.classList.toggle("active", el.id === id);
    });

    document.querySelectorAll("[data-view]").forEach(el => {
      el.classList.toggle("active", el.dataset.view === id);
    });

    $("pageTitle").textContent = titles[id];
  }

  document.querySelectorAll("[data-view]").forEach(button => {
    button.addEventListener("click", () => {
      showView(button.dataset.view);
    });
  });

  function renderRooms(filter = "all") {
    const list = $("roomsList");
    list.replaceChildren();

    const filtered = rooms.filter(room =>
      filter === "all" || room.type === filter
    );

    for (const room of filtered) {
      const item = document.createElement("article");
      item.className = "room";

      const title = document.createElement("strong");
      title.textContent = room.id;

      const name = document.createElement("span");
      name.textContent = room.name;

      const status = document.createElement("small");
      status.textContent = "Статус: непроверен";

      item.append(title, name, status);
      list.appendChild(item);
    }
  }

  document.querySelectorAll("[data-filter]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-filter]").forEach(el => {
        el.classList.toggle("selected", el === button);
      });

      renderRooms(button.dataset.filter);
    });
  });

  async function checkServer() {
    const status = $("serverStatus");
    const connection = $("connectionStatus");

    try {
      const response = await fetch("/api/health", {
        credentials: "same-origin",
        cache: "no-store"
      });

      if (!response.ok) throw new Error("HTTP " + response.status);

      status.textContent = "Сървър: отговаря";
      connection.textContent = "Сървърът отговаря";
      $("systemOverview").textContent =
        "Сървърът отговаря. Административните данни не са заредени.";
    } catch {
      status.textContent = "Сървър: няма потвърдена връзка";
      connection.textContent = "Не е свързан";
      $("systemOverview").textContent =
        "Неуспешна проверка на сървъра.";
    }

    $("lastUpdate").textContent =
      "Последна проверка: " + new Date().toLocaleString("bg-BG");
  }

  $("refreshBtn").addEventListener("click", checkServer);

  $("logoutBtn").addEventListener("click", async () => {
    try {
      await fetch("/api/admin/logout", {
        method: "POST",
        credentials: "same-origin"
      });
    } finally {
      location.assign("/");
    }
  });

  $("accentColor").addEventListener("input", event => {
    document.documentElement.style.setProperty(
      "--red",
      event.target.value
    );
  });

  $("resetTheme").addEventListener("click", () => {
    document.documentElement.style.setProperty("--red", "#ff174f");
    $("accentColor").value = "#ff174f";
  });

  renderRooms();
  checkServer();
})();
