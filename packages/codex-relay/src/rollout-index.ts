import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

import { connect } from "./libsql-database.js";

/**
 * Disposable index over Codex rollout JSONL files.
 *
 * The rollout file stays the source of truth. This store only remembers how
 * far a file has been parsed and the messages that came out of it, so thread
 * loads can parse appended bytes instead of rescanning the whole file.
 * Deleting the database just costs one full re-index.
 */

export type RolloutIndexKey = {
  rolloutPath: string;
  threadId: string;
  workspacePath: string;
};

export type RolloutFileState = {
  fileSize: number;
  indexedBytes: number;
  indexedLines: number;
  modifiedAtMs: number;
  parserState: string;
  tailHash: string;
};

export type IndexedRolloutMessage = {
  lineNumber: number;
  messageJson: string;
  ordinal: number;
};

export type RolloutIndexStore = {
  appendIndex(
    key: RolloutIndexKey,
    state: RolloutFileState,
    messages: IndexedRolloutMessage[],
  ): Promise<void>;
  getFileState(key: RolloutIndexKey): Promise<RolloutFileState | undefined>;
  loadMessages(key: RolloutIndexKey): Promise<IndexedRolloutMessage[]>;
  replaceIndex(
    key: RolloutIndexKey,
    state: RolloutFileState,
    messages: IndexedRolloutMessage[],
  ): Promise<void>;
};

export function createRolloutIndexStore(path: string): RolloutIndexStore {
  let ready: Promise<ReturnType<typeof connect>> | undefined;

  function database() {
    ready ??= (async () => {
      if (path !== ":memory:") {
        await mkdir(dirname(path), { recursive: true });
      }
      const db = connect(path);
      await db.exec(`
        CREATE TABLE IF NOT EXISTS rollout_files (
          thread_id TEXT NOT NULL,
          rollout_path TEXT NOT NULL,
          workspace_path TEXT NOT NULL,
          file_size INTEGER NOT NULL,
          modified_at_ms INTEGER NOT NULL,
          indexed_bytes INTEGER NOT NULL,
          indexed_lines INTEGER NOT NULL,
          tail_hash TEXT NOT NULL,
          parser_state TEXT NOT NULL,
          updated_at INTEGER NOT NULL,
          PRIMARY KEY (thread_id, rollout_path, workspace_path)
        );

        CREATE TABLE IF NOT EXISTS rollout_messages (
          thread_id TEXT NOT NULL,
          rollout_path TEXT NOT NULL,
          workspace_path TEXT NOT NULL,
          line_number INTEGER NOT NULL,
          ordinal INTEGER NOT NULL,
          message_json TEXT NOT NULL,
          PRIMARY KEY (thread_id, rollout_path, workspace_path, line_number, ordinal)
        );
      `);
      return db;
    })();
    return ready;
  }

  async function writeIndex(
    key: RolloutIndexKey,
    state: RolloutFileState,
    messages: IndexedRolloutMessage[],
    replace: boolean,
  ) {
    const db = await database();
    const write = db.transaction(async (tx) => {
      if (replace) {
        await tx
          .prepare(
            `DELETE FROM rollout_messages
             WHERE thread_id = ? AND rollout_path = ? AND workspace_path = ?`,
          )
          .run(key.threadId, key.rolloutPath, key.workspacePath);
      }
      for (const message of messages) {
        await tx
          .prepare(
            `INSERT OR REPLACE INTO rollout_messages (
               thread_id, rollout_path, workspace_path, line_number, ordinal, message_json
             ) VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .run(
            key.threadId,
            key.rolloutPath,
            key.workspacePath,
            message.lineNumber,
            message.ordinal,
            message.messageJson,
          );
      }
      await tx
        .prepare(
          `INSERT INTO rollout_files (
             thread_id, rollout_path, workspace_path, file_size, modified_at_ms,
             indexed_bytes, indexed_lines, tail_hash, parser_state, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (thread_id, rollout_path, workspace_path) DO UPDATE SET
             file_size = excluded.file_size,
             modified_at_ms = excluded.modified_at_ms,
             indexed_bytes = excluded.indexed_bytes,
             indexed_lines = excluded.indexed_lines,
             tail_hash = excluded.tail_hash,
             parser_state = excluded.parser_state,
             updated_at = excluded.updated_at`,
        )
        .run(
          key.threadId,
          key.rolloutPath,
          key.workspacePath,
          state.fileSize,
          Math.round(state.modifiedAtMs),
          state.indexedBytes,
          state.indexedLines,
          state.tailHash,
          state.parserState,
          Date.now(),
        );
    });
    await write();
  }

  return {
    appendIndex(key, state, messages) {
      return writeIndex(key, state, messages, false);
    },
    async getFileState(key) {
      const db = await database();
      const row = await db
        .prepare(
          `SELECT file_size AS fileSize,
                  modified_at_ms AS modifiedAtMs,
                  indexed_bytes AS indexedBytes,
                  indexed_lines AS indexedLines,
                  tail_hash AS tailHash,
                  parser_state AS parserState
           FROM rollout_files
           WHERE thread_id = ? AND rollout_path = ? AND workspace_path = ?`,
        )
        .get(key.threadId, key.rolloutPath, key.workspacePath);
      if (!row) {
        return undefined;
      }
      return {
        fileSize: Number(row.fileSize),
        indexedBytes: Number(row.indexedBytes),
        indexedLines: Number(row.indexedLines),
        modifiedAtMs: Number(row.modifiedAtMs),
        parserState: String(row.parserState),
        tailHash: String(row.tailHash),
      };
    },
    async loadMessages(key) {
      const db = await database();
      const rows = await db
        .prepare(
          `SELECT line_number AS lineNumber, ordinal, message_json AS messageJson
           FROM rollout_messages
           WHERE thread_id = ? AND rollout_path = ? AND workspace_path = ?
           ORDER BY line_number ASC, ordinal ASC`,
        )
        .all(key.threadId, key.rolloutPath, key.workspacePath);
      return rows.map((row) => ({
        lineNumber: Number(row.lineNumber),
        messageJson: String(row.messageJson),
        ordinal: Number(row.ordinal),
      }));
    },
    replaceIndex(key, state, messages) {
      return writeIndex(key, state, messages, true);
    },
  };
}
