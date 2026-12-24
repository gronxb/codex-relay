import { gcm } from "@noble/ciphers/aes.js";
import { fromByteArray, toByteArray } from "base64-js";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";

const storageData = vi.hoisted(() => new Map<string, string | number | boolean>());

vi.mock("react-native-get-random-values", () => ({}));
vi.mock("react-native-mmkv", () => ({
  createMMKV: () => ({
    clearAll: () => storageData.clear(),
    getBoolean: (key: string) => storageData.get(key) as boolean | undefined,
    getNumber: (key: string) => storageData.get(key) as number | undefined,
    getString: (key: string) => storageData.get(key) as string | undefined,
    set: (key: string, value: string | number | boolean) => storageData.set(key, value),
  }),
}));

import {
  decryptResponsePayload,
  encryptRequestPayload,
  noteServerCompressionSupport,
} from "../../../apps/mobile/src/lib/secure-transport.js";

const mobileToServerKey = new Uint8Array(32).fill(7);
const serverToMobileKey = new Uint8Array(32).fill(9);

function nonceFor(sender: "mobile" | "server", counter: number) {
  const nonce = new Uint8Array(12);
  nonce[0] = sender === "mobile" ? 1 : 2;
  new DataView(nonce.buffer).setBigUint64(4, BigInt(counter), false);
  return nonce;
}

function serverEnvelope(plaintext: string, compress: boolean, counter = 1) {
  const bytes = new TextEncoder().encode(plaintext);
  const payload = compress ? deflateRawSync(bytes) : bytes;
  const ciphertext = gcm(serverToMobileKey, nonceFor("server", counter)).encrypt(payload);
  return {
    ciphertext: fromByteArray(ciphertext),
    ...(compress ? { compression: "deflate" as const } : {}),
    counter,
    keyEpoch: 1,
    protocolVersion: 1 as const,
    sender: "server" as const,
  };
}

const largePayload = {
  messages: Array.from({ length: 200 }, (_, index) => ({
    content: `message ${index} with some repeated text to compress`,
    id: `msg-${index}`,
  })),
};

beforeEach(() => {
  storageData.clear();
  storageData.set("key-epoch", 1);
  storageData.set("mobile-to-server-key", fromByteArray(mobileToServerKey));
  storageData.set("server-to-mobile-key", fromByteArray(serverToMobileKey));
  storageData.set("next-mobile-counter", 0);
  storageData.set("last-server-counter", 0);
});

describe("mobile secure transport compression", () => {
  it("decrypts compressed server responses", () => {
    expect(decryptResponsePayload(serverEnvelope(JSON.stringify(largePayload), true))).toEqual(
      largePayload,
    );
  });

  it("still decrypts uncompressed responses from older relays", () => {
    expect(decryptResponsePayload(serverEnvelope(JSON.stringify(largePayload), false))).toEqual(
      largePayload,
    );
  });

  it("does not compress requests until the relay advertises support", () => {
    const envelope = JSON.parse(encryptRequestPayload(largePayload));
    expect(envelope.compression).toBeUndefined();
  });

  it("compresses large requests once the relay advertised support", () => {
    noteServerCompressionSupport(true);
    const envelope = JSON.parse(encryptRequestPayload(largePayload));
    expect(envelope.compression).toBe("deflate");
    const decrypted = gcm(mobileToServerKey, nonceFor("mobile", envelope.counter)).decrypt(
      toByteArray(envelope.ciphertext),
    );
    expect(JSON.parse(new TextDecoder().decode(inflateRawSync(decrypted)))).toEqual(largePayload);
  });

  it("does not compress small requests", () => {
    noteServerCompressionSupport(true);
    const envelope = JSON.parse(encryptRequestPayload({ ok: true }));
    expect(envelope.compression).toBeUndefined();
  });
});
