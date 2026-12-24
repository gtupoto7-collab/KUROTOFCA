"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const {
  createAuthRateLimiter
} = require("../../server/rate-limit/auth-limiter");

const {
  createKeyVerifier
} = require("../../server/auth/key-verifier");

const {
  createEncryptedRelay
} = require("../../core/sessions/session-relay");

const {
  createEphemeralKeyPair,
  deriveSharedKey,
  encryptPacket,
  decryptPacket
} = require("../../core/encryption/e2ee-engine");

const {
  generateDeviceIdentity,
  createRoomAlias
} = require("../../core/identity/identity-core");

function randomSecret() {
  return crypto.randomBytes(32).toString("hex");
}

function request(ip = "127.0.0.1") {
  return {
    headers: {},
    socket: { remoteAddress: ip }
  };
}

test("ACCESS-01: correct key is accepted", () => {
  const verifier = createKeyVerifier(randomSecret());
  const secret = randomSecret();
  const commitment = verifier.commitKey(secret);

  assert.equal(
    verifier.verifyCommitment(secret, commitment),
    true
  );
});

test("ACCESS-02: incorrect key is rejected", () => {
  const verifier = createKeyVerifier(randomSecret());
  const commitment = verifier.commitKey(randomSecret());

  assert.equal(
    verifier.verifyCommitment(randomSecret(), commitment),
    false
  );
});

test("ACCESS-03: modified commitment is rejected", () => {
  const verifier = createKeyVerifier(randomSecret());
  const secret = randomSecret();
  const commitment = verifier.commitKey(secret);

  const altered = randomSecret();

  assert.equal(
    verifier.verifyCommitment(secret, altered),
    false
  );
});

test("ACCESS-04: rate limiter eventually blocks repeated attempts", () => {
  const limiter = createAuthRateLimiter({
    maxAttempts: 2,
    windowMs: 60000,
    blockMs: 30000
  });

  const req = request();
  const results = [];

  for (let i = 0; i < 5; i++) {
    results.push(limiter.checkAndRecord(req).allowed);
  }

  assert.ok(
    results.includes(false),
    "Rate limiter must block repeated attempts"
  );

  const firstBlocked = results.indexOf(false);

  assert.ok(
    results.slice(firstBlocked).every(v => v === false),
    "Requests must remain blocked after threshold"
  );
});

test("ACCESS-05: different IP addresses have independent limits", () => {
  const limiter = createAuthRateLimiter({
    maxAttempts: 2,
    windowMs: 60000,
    blockMs: 30000
  });

  const first = request("192.0.2.10");
  const second = request("192.0.2.20");

  for (let i = 0; i < 5; i++) {
    limiter.checkAndRecord(first);
  }

  assert.equal(
    limiter.checkAndRecord(second).allowed,
    true
  );
});

test("ACCESS-06: encrypted relay rejects replay", () => {
  const relay = createEncryptedRelay();

  const message = {
    senderAlias: "TEST-ALIAS",
    nonce: "test-" + randomSecret(),
    packet: { ciphertext: randomSecret() }
  };

  const first = relay.enqueueCiphertext("ROOM-01", message);
  const second = relay.enqueueCiphertext("ROOM-01", message);

  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
});

test("ACCESS-07: relay stores and retrieves encrypted packets", () => {
  const relay = createEncryptedRelay();

  const packet = {
    ciphertext: randomSecret()
  };

  const result = relay.enqueueCiphertext("ROOM-01", {
    senderAlias: "TEST-ALIAS",
    nonce: randomSecret(),
    packet
  });

  assert.equal(result.ok, true);

  const messages = relay.pullCiphertexts("ROOM-01");

  assert.equal(messages.length, 1);
  assert.deepEqual(messages[0].packet, packet);
});

test("ACCESS-08: different room aliases are generated", async () => {
  const identity = await generateDeviceIdentity("test-device");

  const first = createRoomAlias(
    identity.anonymousId,
    "ROOM-01",
    "epoch-1"
  );

  const second = createRoomAlias(
    identity.anonymousId,
    "ROOM-02",
    "epoch-1"
  );

  assert.notEqual(first, second);
});

test("ACCESS-09: different epochs generate different aliases", async () => {
  const identity = await generateDeviceIdentity("test-device");

  const first = createRoomAlias(
    identity.anonymousId,
    "ROOM-01",
    "epoch-1"
  );

  const second = createRoomAlias(
    identity.anonymousId,
    "ROOM-01",
    "epoch-2"
  );

  assert.notEqual(first, second);
});

test("ACCESS-10: authorized recipient decrypts packet", () => {
  const alice = createEphemeralKeyPair();
  const bob = createEphemeralKeyPair();

  const senderKey = deriveSharedKey(
    alice.privateKeyObject,
    bob.publicKeyDerB64,
    "ROOM-01"
  );

  const receiverKey = deriveSharedKey(
    bob.privateKeyObject,
    alice.publicKeyDerB64,
    "ROOM-01"
  );

  const secret = "private test message";

  const packet = encryptPacket(senderKey, secret, {
    roomId: "ROOM-01"
  });

  assert.equal(
    decryptPacket(receiverKey, packet),
    secret
  );
});

test("ACCESS-11: unrelated recipient cannot decrypt packet", () => {
  const alice = createEphemeralKeyPair();
  const bob = createEphemeralKeyPair();
  const attacker = createEphemeralKeyPair();

  const senderKey = deriveSharedKey(
    alice.privateKeyObject,
    bob.publicKeyDerB64,
    "ROOM-01"
  );

  const wrongKey = deriveSharedKey(
    attacker.privateKeyObject,
    alice.publicKeyDerB64,
    "ROOM-01"
  );

  const packet = encryptPacket(
    senderKey,
    "confidential",
    { roomId: "ROOM-01" }
  );

  assert.throws(() => {
    decryptPacket(wrongKey, packet);
  });
});

test("ACCESS-12: different rooms derive different keys", () => {
  const alice = createEphemeralKeyPair();
  const bob = createEphemeralKeyPair();

  const first = deriveSharedKey(
    alice.privateKeyObject,
    bob.publicKeyDerB64,
    "ROOM-01"
  );

  const second = deriveSharedKey(
    alice.privateKeyObject,
    bob.publicKeyDerB64,
    "ROOM-02"
  );

  assert.notDeepEqual(first, second);
});
