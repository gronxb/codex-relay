import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { createRolloutIndexStore, type RolloutFileState } from "../src/rollout-index.js";

const key = {
  rolloutPath: "/tmp/rollout-thread-1.jsonl",
  threadId: "thread-1",
  workspacePath: "/tmp/workspace",
};

function fileState(overrides: Partial<RolloutFileState> = {}): RolloutFileState {
  return {
    fileSize: 100,
    indexedBytes: 100,
    indexedLines: 2,
    modifiedAtMs: 1_700_000_000_000,
    parserState: "{}",
    tailHash: "abc",
    ...overrides,
  };
}

describe("rollout index store", () => {
  it("round-trips file state and messages in line order", async () => {
    const store = createRolloutIndexStore(":memory:");
    await store.replaceIndex(key, fileState(), [
      { lineNumber: 2, messageJson: '{"id":"b"}', ordinal: 0 },
      { lineNumber: 1, messageJson: '{"id":"a"}', ordinal: 0 },
    ]);

    expect(await store.getFileState(key)).toEqual(fileState());
    expect((await store.loadMessages(key)).map((entry) => entry.messageJson)).toEqual([
      '{"id":"a"}',
      '{"id":"b"}',
    ]);
  });

  it("appends without dropping earlier messages and updates state", async () => {
    const store = createRolloutIndexStore(":memory:");
    await store.replaceIndex(key, fileState(), [
      { lineNumber: 1, messageJson: '{"id":"a"}', ordinal: 0 },
    ]);
    await store.appendIndex(
      key,
      fileState({ fileSize: 160, indexedBytes: 160, indexedLines: 3, tailHash: "def" }),
      [{ lineNumber: 3, messageJson: '{"id":"c"}', ordinal: 0 }],
    );

    expect((await store.loadMessages(key)).map((entry) => entry.lineNumber)).toEqual([1, 3]);
    expect(await store.getFileState(key)).toMatchObject({ indexedBytes: 160, tailHash: "def" });
  });

  it("replace clears messages from a previous index of the same file", async () => {
    const store = createRolloutIndexStore(":memory:");
    await store.replaceIndex(key, fileState(), [
      { lineNumber: 1, messageJson: '{"id":"old"}', ordinal: 0 },
      { lineNumber: 2, messageJson: '{"id":"older"}', ordinal: 0 },
    ]);
    await store.replaceIndex(key, fileState({ indexedBytes: 40, indexedLines: 1 }), [
      { lineNumber: 1, messageJson: '{"id":"new"}', ordinal: 0 },
    ]);

    expect((await store.loadMessages(key)).map((entry) => entry.messageJson)).toEqual([
      '{"id":"new"}',
    ]);
  });

  it("loads message pages newest-first by cursor and reports totals", async () => {
    const store = createRolloutIndexStore(":memory:");
    await store.replaceIndex(
      key,
      fileState({ indexedLines: 5 }),
      [1, 2, 3, 4, 5].map((lineNumber) => ({
        lineNumber,
        messageJson: `{"id":"m${lineNumber}"}`,
        ordinal: 0,
      })),
    );

    const latest = await store.loadMessagePage(key, { limit: 2 });
    expect(latest.messages.map((entry) => entry.lineNumber)).toEqual([4, 5]);
    expect(latest.hasMoreBefore).toBe(true);
    expect(latest.totalCount).toBe(5);

    const older = await store.loadMessagePage(key, { beforeLineNumber: 4, limit: 2 });
    expect(older.messages.map((entry) => entry.lineNumber)).toEqual([2, 3]);
    expect(older.hasMoreBefore).toBe(true);

    const oldest = await store.loadMessagePage(key, { beforeLineNumber: 2, limit: 2 });
    expect(oldest.messages.map((entry) => entry.lineNumber)).toEqual([1]);
    expect(oldest.hasMoreBefore).toBe(false);

    const empty = await store.loadMessagePage(key, { beforeLineNumber: 1, limit: 2 });
    expect(empty.messages).toEqual([]);
    expect(empty.hasMoreBefore).toBe(false);
  });

  it("remembers the rollout path for a thread", async () => {
    const store = createRolloutIndexStore(":memory:");
    expect(await store.findRolloutPath(key.threadId, key.workspacePath)).toBeUndefined();
    await store.replaceIndex(key, fileState(), []);
    expect(await store.findRolloutPath(key.threadId, key.workspacePath)).toBe(key.rolloutPath);
    expect(await store.findRolloutPath(key.threadId, "/tmp/other")).toBeUndefined();
  });

  it("keeps indexes for different workspaces apart and persists to disk", async () => {
    const directory = await mkdtemp(join(tmpdir(), "codex-relay-rollout-index-"));
    const path = join(directory, "rollout-index.db");
    const first = createRolloutIndexStore(path);
    await first.replaceIndex(key, fileState(), [
      { lineNumber: 1, messageJson: '{"id":"a"}', ordinal: 0 },
    ]);

    const reopened = createRolloutIndexStore(path);
    expect(await reopened.getFileState(key)).toEqual(fileState());
    expect(
      await reopened.getFileState({ ...key, workspacePath: "/tmp/other-workspace" }),
    ).toBeUndefined();
  });
});
