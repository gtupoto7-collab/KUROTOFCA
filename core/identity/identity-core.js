const nodeCrypto = require("crypto");

function toBase64Url(buf) {
  return Buffer.from(buf)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function sha256Hex(input) {
  return nodeCrypto.createHash("sha256").update(input).digest("hex");
}

function computeFingerprint(publicKeyJwkOrPem) {
  const canonical = typeof publicKeyJwkOrPem === "string"
    ? publicKeyJwkOrPem.trim()
    : JSON.stringify(publicKeyJwkOrPem);
  const hex = sha256Hex(canonical);
  return hex.match(/.{1,4}/g).slice(0, 8).join("-").toUpperCase();
}

async function generateDeviceIdentity(label = "anon-device") {
  if (globalThis.crypto && globalThis.crypto.subtle) {
    const keyPair = await globalThis.crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"]
    );
    const publicJwk = await globalThis.crypto.subtle.exportKey("jwk", keyPair.publicKey);
    const privateJwk = await globalThis.crypto.subtle.exportKey("jwk", keyPair.privateKey);
    const fingerprint = computeFingerprint(publicJwk);
    const anonymousId = "ID-" + sha256Hex(JSON.stringify(publicJwk)).slice(0, 16).toUpperCase();

    return {
      version: "ZK-ID-V1",
      label: String(label || "anon-device").slice(0, 32),
      anonymousId,
      fingerprint,
      publicKeyJwk: publicJwk,
      privateKeyJwk: privateJwk,
      createdAt: new Date().toISOString()
    };
  }

  const { publicKey, privateKey } = nodeCrypto.generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" }
  });
  const fingerprint = computeFingerprint(publicKey);
  const anonymousId = "ID-" + sha256Hex(publicKey).slice(0, 16).toUpperCase();

  return {
    version: "ZK-ID-V1-NODE",
    label: String(label || "anon-device").slice(0, 32),
    anonymousId,
    fingerprint,
    publicKeyPem: publicKey,
    privateKeyPem: privateKey,
    createdAt: new Date().toISOString()
  };
}

function createRoomAlias(anonymousId, roomId, epochSalt = "") {
  const digest = sha256Hex(`${anonymousId}|${String(roomId || "").toUpperCase()}|${epochSalt}`);
  return "ALIAS-" + digest.slice(0, 12).toUpperCase();
}

function buildLocalKeyVaultClientScript() {
  return `
export const ZK_VAULT_STORAGE_KEY = "kur_zk_identity_v1";

export async function loadOrCreateLocalIdentity(storage = globalThis.localStorage) {
  const raw = storage ? storage.getItem(ZK_VAULT_STORAGE_KEY) : null;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.anonymousId && parsed.publicKeyJwk && parsed.privateKeyJwk) {
        return parsed;
      }
    } catch {}
  }

  const keyPair = await globalThis.crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"]
  );
  const publicKeyJwk = await globalThis.crypto.subtle.exportKey("jwk", keyPair.publicKey);
  const hashBuf = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(publicKeyJwk))
  );
  const hex = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, "0")).join("");
  const identity = {
    version: "ZK-ID-V1",
    anonymousId: "ID-" + hex.slice(0, 16).toUpperCase(),
    fingerprint: hex.match(/.{1,4}/g).slice(0, 8).join("-").toUpperCase(),
    publicKeyJwk,
    createdAt: new Date().toISOString()
  };

  if (storage) {
    storage.setItem(ZK_VAULT_STORAGE_KEY, JSON.stringify(identity));
  }
  return identity;
}
`.trim();
}

module.exports = {
  generateDeviceIdentity,
  computeFingerprint,
  createRoomAlias,
  buildLocalKeyVaultClientScript,
  toBase64Url
};
