const nodeCrypto = require("crypto");

function createEncryptedRelay(options = {}) {
  const maxQueuePerRoom = Number(options.maxQueuePerRoom) || 200;
  const defaultTtlMs = Number(options.defaultTtlMs) || 6 * 60 * 60 * 1000;
  const seenNonces = new Map();
  const roomQueues = new Map();

  function pruneExpired(now = Date.now()) {
    for (const [nonce, exp] of seenNonces.entries()) {
      if (exp <= now) seenNonces.delete(nonce);
    }
    for (const [roomId, list] of roomQueues.entries()) {
      const kept = list.filter((item) => item.expiresAt > now);
      if (kept.length) roomQueues.set(roomId, kept);
      else roomQueues.delete(roomId);
    }
  }

  function enqueueCiphertext(roomId, envelope, now = Date.now()) {
    pruneExpired(now);
    const rId = String(roomId || "").trim().toUpperCase();
    if (!rId) return { ok: false, error: "MISSING_ROOM" };

    const nonce = String((envelope && envelope.nonce) || "").trim();
    if (!nonce) return { ok: false, error: "MISSING_NONCE" };
    const nonceKey = `${rId}:${nonce}`;
    if (seenNonces.has(nonceKey)) return { ok: false, error: "REPLAY_DETECTED" };

    const packet = envelope && envelope.packet;
    if (!packet || typeof packet !== "object") {
      return { ok: false, error: "INVALID_CIPHERTEXT_ENVELOPE" };
    }

    const hasFullGcm = Boolean(
      packet.ciphertextB64 &&
      packet.ivB64 &&
      (packet.tagB64 || packet.authTag)
    );
    const hasCompactTestCipher = Boolean(packet.ciphertext && typeof packet.ciphertext === "string");

    if (!hasFullGcm && !hasCompactTestCipher) {
      return { ok: false, error: "INVALID_CIPHERTEXT_ENVELOPE" };
    }

    const ttlMs = Math.min(
      Math.max(Number(envelope.ttlMs) || defaultTtlMs, 5000),
      24 * 60 * 60 * 1000
    );
    const relayId = "REL-" + nodeCrypto.randomBytes(8).toString("hex").toUpperCase();

    seenNonces.set(nonceKey, now + ttlMs);
    const queue = roomQueues.get(rId) || [];
    queue.push({
      relayId,
      roomId: rId,
      senderAlias: String(envelope.senderAlias || "ANON").slice(0, 32),
      nonce,
      packet,
      createdAt: now,
      expiresAt: now + ttlMs
    });
    if (queue.length > maxQueuePerRoom) {
      queue.splice(0, queue.length - maxQueuePerRoom);
    }
    roomQueues.set(rId, queue);

    return { ok: true, relayId, expiresAt: now + ttlMs };
  }

  function pullCiphertexts(roomId, afterRelayId = "", now = Date.now()) {
    pruneExpired(now);
    const rId = String(roomId || "").trim().toUpperCase();
    const queue = roomQueues.get(rId) || [];
    if (!afterRelayId) return queue.slice();
    const idx = queue.findIndex((x) => x.relayId === afterRelayId);
    return idx >= 0 ? queue.slice(idx + 1) : queue.slice();
  }

  function purgeRoom(roomId) {
    const rId = String(roomId || "").trim().toUpperCase();
    roomQueues.delete(rId);
    return { ok: true, roomId: rId };
  }

  return { enqueueCiphertext, pullCiphertexts, purgeRoom, pruneExpired };
}

module.exports = { createEncryptedRelay };
