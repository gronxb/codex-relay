import { gcm } from "@noble/ciphers/aes.js";
import { fromByteArray } from "base64-js";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";

import {
  compressionThresholdBytes,
  decryptFromMobile,
  encryptForMobile,
  type SecureSession,
} from "../src/secure-transport.js";

function testSession(): SecureSession {
  return {
    keyEpoch: 1,
    lastMobileCounter: -1,
    mobileToServerKey: new Uint8Array(32).fill(7),
    nextServerCounter: 0,
    serverToMobileKey: new Uint8Array(32).fill(9),
  };
}

function nonceFor(sender: "mobile" | "server", counter: number) {
  const nonce = new Uint8Array(12);
  nonce[0] = sender === "mobile" ? 1 : 2;
  new DataView(nonce.buffer).setBigUint64(4, BigInt(counter), false);
  return nonce;
}

function decryptServerEnvelope(
  session: SecureSession,
  envelope: ReturnType<typeof encryptForMobile>,
) {
  const decrypted = gcm(session.serverToMobileKey, nonceFor("server", envelope.counter)).decrypt(
    Uint8Array.from(atob(envelope.ciphertext), (char) => char.charCodeAt(0)),
  );
  const plaintext = envelope.compression === "deflate" ? inflateRawSync(decrypted) : decrypted;
  return new TextDecoder().decode(plaintext);
}

function mobileEnvelope(session: SecureSession, plaintext: string, compress: boolean) {
  const bytes = new TextEncoder().encode(plaintext);
  const payload = compress ? deflateRawSync(bytes) : bytes;
  const ciphertext = gcm(session.mobileToServerKey, nonceFor("mobile", 0)).encrypt(payload);
  return {
    ciphertext: fromByteArray(ciphertext),
    ...(compress ? { compression: "deflate" as const } : {}),
    counter: 0,
    keyEpoch: session.keyEpoch,
    protocolVersion: 1 as const,
    sender: "mobile" as const,
  };
}

const largePayload = JSON.stringify({
  messages: Array.from({ length: 200 }, (_, index) => ({
    content: `message ${index} with some repeated text to compress`,
    id: `msg-${index}`,
  })),
});

describe("secure transport compression", () => {
  it("compresses large payloads when the client advertised support", () => {
    const session = testSession();
    const envelope = encryptForMobile(session, largePayload, { compress: true });
    expect(envelope.compression).toBe("deflate");
    expect(envelope.ciphertext.length).toBeLessThan(largePayload.length / 2);
    expect(decryptServerEnvelope(session, envelope)).toBe(largePayload);
  });

  it("does not compress when the client did not advertise support", () => {
    const session = testSession();
    const envelope = encryptForMobile(session, largePayload);
    expect(envelope.compression).toBeUndefined();
    expect(decryptServerEnvelope(session, envelope)).toBe(largePayload);
  });

  it("does not compress payloads below the threshold", () => {
    const session = testSession();
    const small = JSON.stringify({ ok: true });
    expect(small.length).toBeLessThan(compressionThresholdBytes);
    const envelope = encryptForMobile(session, small, { compress: true });
    expect(envelope.compression).toBeUndefined();
    expect(decryptServerEnvelope(session, envelope)).toBe(small);
  });

  it("decrypts compressed mobile requests", () => {
    const session = testSession();
    expect(decryptFromMobile(session, mobileEnvelope(session, largePayload, true))).toBe(
      largePayload,
    );
  });

  it("still decrypts uncompressed mobile requests from older clients", () => {
    const session = testSession();
    expect(decryptFromMobile(session, mobileEnvelope(session, largePayload, false))).toBe(
      largePayload,
    );
  });

  it("rejects unknown compression values", () => {
    const session = testSession();
    const envelope = { ...mobileEnvelope(session, largePayload, false), compression: "gzip" };
    expect(() => decryptFromMobile(session, envelope)).toThrow();
  });
});
