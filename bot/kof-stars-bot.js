const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const BOT_TOKEN = process.env.KOF_BOT_TOKEN;
if (!BOT_TOKEN) { console.error("MISSING_KOF_BOT_TOKEN"); process.exit(1); }
const KEEPER_REF = process.env.KOF_KEEPER_REF || "UQBOxLg-Vq86U_y1oJyUFTmvn6tedptaPQ4d3CDUq4O2T_7H";
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || "https://kurotofca.onrender.com").replace(/\/+$/, "");
const REG_PATH = path.join(process.cwd(), "data", "economy-registry.json");

// Цени в EUR и ориентировъчни Telegram Stars (XTR) пакети
const PACKAGES = {
  FREE_TRIAL: {
    id: "FREE_TRIAL",
    title: "FREE SECRET CHAT (Нови клиенти · T1)",
    eur: 0,
    stars: 0,
    tier: "T1",
    days: 1,
    note: "1 поканен, 24h лимит, 72h reset"
  },
  T1_PROMO_16: {
    id: "T1_PROMO_16",
    title: "ROOT СТАЯ T1 (Промо 16€ еднократно)",
    eur: 16,
    stars: 850,
    tier: "T1",
    days: 3650,
    rootBuy: true,
    note: "До 5 подстаички + Arnia Guard"
  },
  T2_RENT_3_FOR_7: {
    id: "T2_RENT_3_FOR_7",
    title: "VAULT T2 Наем (Плати 3 дни -> Получи 7 дни)",
    eur: 7.5,
    stars: 400,
    tier: "T2",
    days: 7,
    promo: "3_FOR_7",
    note: "2.50€/ден промо · до 1000 чов"
  },
  T3_RENT_5_PLUS_FREE: {
    id: "T3_RENT_5_PLUS_FREE",
    title: "TOPSEC T3 Наем (5 дни + 1 FREE бонус ден)",
    eur: 17.5,
    stars: 920,
    tier: "T3",
    days: 6,
    promo: "5_PLUS_FREE",
    note: "3.50€/ден · изисква верификация"
  },
  SUB_PRO_30D: {
    id: "SUB_PRO_30D",
    title: "АБОНАМЕНТ PRO 30 дни (RAM + Priority)",
    eur: 29,
    stars: 1500,
    tier: "T2",
    days: 30,
    note: "Месечен абонамент"
  }
};

function loadRegistrySafe() {
  try {
    if (!fs.existsSync(REG_PATH)) {
      return { rentals: {}, ownership: {}, paymentQueue: {}, starsLedger: [] };
    }
    const raw = JSON.parse(fs.readFileSync(REG_PATH, "utf8"));
    return {
      rentals: raw.rentals || {},
      ownership: raw.ownership || {},
      paymentQueue: raw.paymentQueue || {},
      starsLedger: Array.isArray(raw.starsLedger) ? raw.starsLedger : []
    };
  } catch {
    return { rentals: {}, ownership: {}, paymentQueue: {}, starsLedger: [] };
  }
}

function saveRegistryAtomic(reg) {
  fs.mkdirSync(path.dirname(REG_PATH), { recursive: true });
  const tmp = `${REG_PATH}.bot.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(reg, null, 2), "utf8");
  fs.renameSync(tmp, REG_PATH);
}

function pickFreeRoom(reg, tier) {
  const prefixes = tier === "T3"
    ? Array.from({ length: 15 }, (_, i) => `TOPSEC-${String(i + 1).padStart(2, "0")}`)
    : tier === "T2"
      ? Array.from({ length: 14 }, (_, i) => `VAULT-${String(i + 1).padStart(2, "0")}`)
      : Array.from({ length: 20 }, (_, i) => `ROOM-${String(i + 1).padStart(2, "0")}`);

  const now = Date.now();
  for (const roomId of prefixes) {
    const owned = Boolean(reg.ownership && reg.ownership[roomId]);
    const r = reg.rentals && reg.rentals[roomId];
    const rented = Boolean(r && Number(r.expiresAt || 0) > now);
    if (!owned && !rented) return roomId;
  }
  return prefixes[0];
}

async function tgApi(method, body) {
  const resp = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  return resp.json();
}

function grantAccessFromStars(telegramUserId, pkg, chargeId) {
  const reg = loadRegistrySafe();
  const now = Date.now();
  const roomId = pickFreeRoom(reg, pkg.tier);
  const accessKey = `KOF-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;

  if (pkg.rootBuy) {
    const ownerToken = `OWN-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;
    reg.ownership[roomId] = {
      roomId,
      tier: pkg.tier,
      status: "OWNER_ROOT_RED",
      ownerTag: `TG:${telegramUserId}`,
      ownerToken,
      priceEur: pkg.eur,
      soldAt: now,
      maxUsers: 25,
      maxSubRooms: 5,
      subRooms: [],
      arniaGuard: { enabled: true, botName: "ARNIA-GUARD", mode: "RAM_KILLSWITCH" }
    };
    reg.starsLedger.push({
      id: chargeId,
      tgUserId: telegramUserId,
      packageId: pkg.id,
      stars: pkg.stars,
      eur: pkg.eur,
      roomId,
      ownerToken,
      keeperRefMasked: `${KEEPER_REF.slice(0, 6)}...${KEEPER_REF.slice(-6)}`,
      createdAt: now
    });
    saveRegistryAtomic(reg);
    return {
      roomId,
      accessKey,
      ownerToken,
      url: `${PUBLIC_BASE_URL}/chat.html?room=${encodeURIComponent(roomId)}&ownerToken=${encodeURIComponent(ownerToken)}`
    };
  }

  const expiresAt = now + pkg.days * 86400000;
  reg.rentals[roomId] = {
    roomId,
    tier: pkg.tier,
    upgradedTier: pkg.tier === "T2" ? "T3_UPGRADED" : pkg.tier,
    days: pkg.days,
    expiresAt,
    paymentRef: chargeId,
    grossEur: pkg.eur,
    promo: pkg.promo || null,
    tgUserId: telegramUserId,
    autoWipeOnExpire: true,
    assignedAt: now
  };
  reg.starsLedger.push({
    id: chargeId,
    tgUserId: telegramUserId,
    packageId: pkg.id,
    stars: pkg.stars,
    eur: pkg.eur,
    roomId,
    accessKey,
    keeperRefMasked: `${KEEPER_REF.slice(0, 6)}...${KEEPER_REF.slice(-6)}`,
    createdAt: now
  });
  saveRegistryAtomic(reg);
  return {
    roomId,
    accessKey,
    expiresAt,
    url: `${PUBLIC_BASE_URL}/chat.html?room=${encodeURIComponent(roomId)}&key=${encodeURIComponent(accessKey)}`
  };
}


// KUR_BOT_IDEMPOTENCY_V1
const ADMIN_TG_ID = String(process.env.KOF_ADMIN_TG_ID || "").trim();

function hasChargeId(reg, chargeId) {
  if (!chargeId) return false;
  return (reg.starsLedger || []).some((x) => x && x.id === chargeId);
}

function exportSummarySnapshot() {
  const reg = loadRegistrySafe();
  const now = Date.now();
  const activeRentals = Object.entries(reg.rentals || {})
    .filter(([, v]) => v && Number(v.expiresAt || 0) > now)
    .map(([roomId, v]) => ({ roomId, tier: v.tier, expiresAt: v.expiresAt, promo: v.promo || null }));
  const ownedRooms = Object.entries(reg.ownership || {}).map(([roomId, v]) => ({
    roomId,
    tier: v.tier,
    priceEur: v.priceEur,
    status: v.status
  }));
  const ledger = reg.starsLedger || [];
  const totalStars = ledger.reduce((a, x) => a + Number(x.stars || 0), 0);
  return {
    exportedAt: now,
    keeperRefMasked: KEEPER_REF.slice(0, 6) + "..." + KEEPER_REF.slice(-6),
    totalPayments: ledger.length,
    totalStars,
    activeRentals,
    ownedRooms
  };
}

async function sendMenu(chatId) {
  const text = [
    "<b>KOF SECRET BOT · СТАИ, НАЕМИ &amp; STARS (XTR)</b>",
    "• <b>FREE (нови клиенти):</b> евтина T1 стая, 1 поканен, 24h лимит / 72h reset",
    "• <b>T1 Промо:</b> 16€ еднократно ROOT (до 5 подстаички)",
    "• <b>T2 VAULT:</b> 3 дни плащаш -> <b>7 дни</b> получаваш (2.50€/ден)",
    "• <b>T3 TOPSEC:</b> 5 дни -> <b>FREE бонус</b> (3.50€/ден)",
    "• <b>Абонамент 30д:</b> PRO RAM достъп",
    "<i>Ако нямаш достатъчно Stars, Telegram ще ти предложи да купиш директно при плащане.</i>"
  ].join("\n");

  await tgApi("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [{ text: "FREE CHAT (Нов клиент)", callback_data: "FREE_TRIAL" }],
        [{ text: "ROOT T1 · 16€ (850 ⭐)", callback_data: "BUY:T1_PROMO_16" }],
        [{ text: "VAULT 3->7 дни (400 ⭐)", callback_data: "BUY:T2_RENT_3_FOR_7" }],
        [{ text: "TOPSEC 5+FREE (920 ⭐)", callback_data: "BUY:T3_RENT_5_PLUS_FREE" }],
        [{ text: "АБОНАМЕНТ 30д (1500 ⭐)", callback_data: "BUY:SUB_PRO_30D" }]
      ]
    }
  });
}

async function runPolling() {
  let offset = 0;
  console.log("KOF_SECRET_BOT_STARTED (Telegram Stars XTR)");
  while (true) {
    try {
      const res = await tgApi("getUpdates", { offset, timeout: 25 });
      const updates = Array.isArray(res.result) ? res.result : [];
      for (const u of updates) {
        offset = u.update_id + 1;

        if (u.message && u.message.text) {
          const chatId = u.message.chat.id;
          const txt = u.message.text.trim();
          if (txt === "/start" || txt === "/menu") {
            await sendMenu(chatId);
          } else if (txt === "/status" || txt === "/export") {
  const snap = exportSummarySnapshot();
  await tgApi("sendMessage", { chat_id: chatId, text: "<pre>" + JSON.stringify(snap, null, 2).slice(0, 3800) + "</pre>", parse_mode: "HTML" });
} else if (txt === "/keeper") {
            const reg = loadRegistrySafe();
            const sumStars = reg.starsLedger.reduce((a, x) => a + Number(x.stars || 0), 0);
            await tgApi("sendMessage", {
              chat_id: chatId,
              text: `Keeper ref: <code>${KEEPER_REF.slice(0, 8)}...</code>\nЗаписани плащания: ${reg.starsLedger.length}\nОбщо Stars: ${sumStars} ⭐`,
              parse_mode: "HTML"
            });
          }
        }

        if (u.callback_query) {
          const cq = u.callback_query;
          const chatId = cq.message.chat.id;
          const data = String(cq.data || "");
          await tgApi("answerCallbackQuery", { callback_query_id: cq.id });

          if (data === "FREE_TRIAL") {
            const granted = grantAccessFromStars(cq.from.id, PACKAGES.FREE_TRIAL, `FREE-${Date.now()}`);
            await tgApi("sendMessage", {
              chat_id: chatId,
              text: `FREE стая активирана: <b>${granted.roomId}</b>\nКлюч: <code>${granted.accessKey}</code>\nЛинк: ${granted.url}`,
              parse_mode: "HTML"
            });
            continue;
          }

          if (data.startsWith("BUY:")) {
            const pkgId = data.slice(4);
            const pkg = PACKAGES[pkgId];
            if (!pkg) continue;
            await tgApi("sendInvoice", {
              chat_id: chatId,
              title: pkg.title,
              description: `${pkg.note} · ${pkg.eur}€ еквивалент`,
              payload: JSON.stringify({ pkgId, tgUserId: cq.from.id }),
              currency: "XTR",
              prices: [{ label: pkg.title.slice(0, 32), amount: pkg.stars }]
            });
          }
        }

        if (u.pre_checkout_query) {
          await tgApi("answerPreCheckoutQuery", {
            pre_checkout_query_id: u.pre_checkout_query.id,
            ok: true
          });
        }

        if (u.message && u.message.successful_payment) {
          const sp = u.message.successful_payment;
          let payload = {};
          try { payload = JSON.parse(sp.invoice_payload || "{}"); } catch {}
          const pkg = PACKAGES[payload.pkgId] || PACKAGES.T2_RENT_3_FOR_7;
          const chargeId = sp.telegram_payment_charge_id || `XTR-${Date.now()}`;
          const preReg = loadRegistrySafe();
if (hasChargeId(preReg, chargeId)) {
  await tgApi('sendMessage', { chat_id: u.message.chat.id, text: 'Това плащане вече е обработено: <code>' + chargeId + '</code>', parse_mode: 'HTML' });
  continue;
}
const granted = grantAccessFromStars(u.message.from.id, pkg, chargeId);
if (ADMIN_TG_ID) {
  await tgApi('sendMessage', { chat_id: ADMIN_TG_ID, text: '⭐ Ново Stars плащане: ' + pkg.stars + ' ⭐ (' + pkg.eur + '€) -> ' + granted.roomId + ' | charge: <code>' + chargeId + '</code>', parse_mode: 'HTML' });
}

          await tgApi("sendMessage", {
            chat_id: u.message.chat.id,
            text: [
              `Плащането в Stars е потвърдено (<code>${chargeId}</code>).`,
              `Стая: <b>${granted.roomId}</b>`,
              granted.ownerToken ? `ROOT токен: <code>${granted.ownerToken}</code>` : `Ключ: <code>${granted.accessKey}</code>`,
              `Линк: ${granted.url}`
            ].join("\n"),
            parse_mode: "HTML"
          });
        }
      }
    } catch {
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

runPolling();
