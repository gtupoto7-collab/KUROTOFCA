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

// KUR_ADMIN_ECONOMY_UI_V1
(async () => {
  const payBox = document.getElementById("paymentsData");
  if (!payBox) return;
  try {
    const r = await fetch("/api/rooms/economy", { credentials: "same-origin", cache: "no-store" });
    if (!r.ok) return;
    const data = await r.json();
    const t2 = data.pricing.tiers.T2.rentEurPerDay;
    const t3 = data.pricing.tiers.T3.rentEurPerDay;
    const t1Buy = data.pricing.tiers.T1.buyEur;
    const t2Buy = data.pricing.tiers.T2.buyEur;

    payBox.className = "";
    payBox.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:14px;">
        <div class="room"><strong>ROOM (T1)</strong><span>Pokupka: ${t1Buy} EUR</span><small>Sublease/Resale: 90% sobstvenik / 10% firma</small></div>
        <div class="room"><strong>VAULT (T2)</strong><span>Naem: ${t2} EUR/den · Pokupka: ${t2Buy} EUR</span><small>Sublease/Resale: 90% sobstvenik / 10% firma</small></div>
        <div class="room"><strong>TOPSEC (T3)</strong><span>Naem: ${t3} EUR/den · DOC+VERIFY</span><small>Sublease/Resale: 90% sobstvenik / 10% firma</small></div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
        <input id="ecoRoomId" placeholder="VAULT-01 / TOPSEC-01 / ROOM-01" style="padding:8px;border-radius:8px;border:1px solid #555;background:#090611;color:#fff;">
        <input id="ecoDays" type="number" min="1" max="365" value="1" style="width:80px;padding:8px;border-radius:8px;border:1px solid #555;background:#090611;color:#fff;">
        <input id="ecoDoc" placeholder="Doc ref (za TOPSEC)" style="padding:8px;border-radius:8px;border:1px solid #555;background:#090611;color:#fff;">
        <button id="ecoBuyBtn" class="action-btn" type="button">KUPI / PREPRODAY</button>
        <button id="ecoRentBtn" class="action-btn" type="button">PUSNI POD NAEM</button>
      </div>
      <pre id="ecoOut" style="margin-top:12px;padding:10px;border-radius:8px;background:#05030c;color:#9efaff;white-space:pre-wrap;"></pre>
    `;

    const out = document.getElementById("ecoOut");
    document.getElementById("ecoBuyBtn")?.addEventListener("click", async () => {
      const roomId = document.getElementById("ecoRoomId").value.trim().toUpperCase();
      const ownershipDocRef = document.getElementById("ecoDoc").value.trim();
      const res = await fetch("/api/rooms/buy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId, buyerTag: "ADMIN-PANEL", ownershipDocRef })
      });
      out.textContent = JSON.stringify(await res.json(), null, 2);
    });
    document.getElementById("ecoRentBtn")?.addEventListener("click", async () => {
      const roomId = document.getElementById("ecoRoomId").value.trim().toUpperCase();
      const days = Number(document.getElementById("ecoDays").value || 1);
      const res = await fetch("/api/rooms/rent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId, days, renterTag: "ADMIN-PANEL" })
      });
      out.textContent = JSON.stringify(await res.json(), null, 2);
    });
  } catch {}
})();


// KUR_ADMIN_SIM_EXPIRE_UI_V1
// KUR_ADMIN_REVOKE_RENTAL_UI_V1
(() => {
  async function loadActiveRentals() {
    const payBox = document.getElementById("paymentsData");
    if (!payBox) return;
    try {
      const r = await fetch("/api/rooms/economy", { credentials: "same-origin", cache: "no-store" });
      if (!r.ok) return;
      const data = await r.json();
      const active = (data.items || []).filter((it) => it.rentalActive);

      let host = document.getElementById("kurActiveRentalsWrap");
      if (!host) {
        host = document.createElement("div");
        host.id = "kurActiveRentalsWrap";
        host.style.marginTop = "14px";
        payBox.appendChild(host);
      }

      host.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <strong>АКТИВНИ НАЕМИ (${active.length})</strong>
        </div>
        <div id="kurActiveRentalsList" style="display:grid;gap:8px;"></div>
      `;

      const listEl = document.getElementById("kurActiveRentalsList");
      if (!active.length) {
        listEl.innerHTML = '<div style="font-size:12px;opacity:.7;">Няма активни наеми.</div>';
        return;
      }

      for (const it of active) {
        const card = document.createElement("div");
        card.className = "room";
        card.style.display = "flex";
        card.style.justifyContent = "space-between";
        card.style.alignItems = "center";
        card.style.flexWrap = "wrap";
        card.style.gap = "8px";

        const expTxt = it.rentalExpiresAt ? new Date(it.rentalExpiresAt).toLocaleString("bg-BG") : "-";
        card.innerHTML = `
          <div>
            <strong>${it.roomId} (${it.tier})</strong>
            <div style="font-size:12px;opacity:.85;">Изтича: ${expTxt}</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="action-btn" data-expire-room="${it.roomId}">СИМУЛИРАЙ ИЗТИЧАНЕ</button>
            <button type="button" class="action-btn" data-revoke-room="${it.roomId}">СПРИ НАЕМ</button>
          </div>
        `;

        
        card.querySelector("[data-expire-room]")?.addEventListener("click", async () => {
          const res = await fetch("/api/admin/rentals/simulate-expire", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ roomId: it.roomId })
          });
          const out = await res.json();
          const outBox = document.getElementById("ecoOut");
          if (outBox) outBox.textContent = JSON.stringify(out, null, 2);
          loadActiveRentals();
        });

        card.querySelector("[data-revoke-room]")?.addEventListener("click", async () => {
          const res = await fetch("/api/admin/rentals/revoke", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ roomId: it.roomId })
          });
          const out = await res.json();
          const outBox = document.getElementById("ecoOut");
          if (outBox) outBox.textContent = JSON.stringify(out, null, 2);
          loadActiveRentals();
        });

        listEl.appendChild(card);
      }
    } catch {}
  }

  document.addEventListener("DOMContentLoaded", () => setTimeout(loadActiveRentals, 350));
  setTimeout(loadActiveRentals, 750);
})();


// KUR_ADMIN_PRUNE_PAYMENTS_UI_V1
(() => {
  function ensurePruneBtn() {
    const payBox = document.getElementById("paymentsData");
    if (!payBox || document.getElementById("kurPruneApprovedBtn")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "kurPruneApprovedBtn";
    btn.className = "action-btn";
    btn.style.marginBottom = "8px";
    btn.textContent = "ИЗЧИСТИ ОДОБРЕНИТЕ ОТ ОПАШКАТА";
    btn.addEventListener("click", async () => {
      const res = await fetch("/api/admin/payments/prune-approved", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin"
      });
      const out = await res.json();
      const outBox = document.getElementById("ecoOut");
      if (outBox) outBox.textContent = JSON.stringify(out, null, 2);
      if (typeof loadPayments === "function") loadPayments();
    });
    payBox.prepend(btn);
  }
  document.addEventListener("DOMContentLoaded", () => setTimeout(ensurePruneBtn, 300));
  setTimeout(ensurePruneBtn, 700);
})();

})();
