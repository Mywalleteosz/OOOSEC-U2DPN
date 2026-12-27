import { mkdir, readFile, rename, writeFile, chmod, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { homedir } from "node:os";
import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";

const sessionStorePath = resolve(
  env.agentSessionStorePath ||
  `${homedir()}/.local/state/ooosec-u2dpn/sessions.json`
);
const outboxPath = `${sessionStorePath}.outbox.json`;
let cache;
let writeQueue = Promise.resolve();

function isValidRecord(record) {
  return Boolean(
    record && typeof record === "object" && !Array.isArray(record) &&
    typeof record.chatId === "string" && record.chatId.length > 0 &&
    (record.operation === "create"
      ? record.sessionId === null
      : record.operation === "continue" && typeof record.sessionId === "string" && record.sessionId.length > 0 && !/\s/.test(record.sessionId)) &&
    typeof record.idempotencyKey === "string" && record.idempotencyKey.length >= 16 &&
    typeof record.message === "string" && record.message.length > 0 &&
    Number.isFinite(record.createdAt)
  );
}

async function loadOutbox() {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(await readFile(outboxPath, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid structure");
    for (const [chatId, record] of Object.entries(parsed)) {
      if (!isValidRecord(record) || record.chatId !== chatId) throw new Error("invalid record");
    }
    cache = parsed;
  } catch (error) {
    if (error.code !== "ENOENT") throw new Error("Agent pending-message journal could not be read");
    cache = Object.create(null);
  }
  return cache;
}

async function persistOutbox(data) {
  const directory = dirname(outboxPath);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await chmod(directory, 0o700);
  const temporaryPath = `${outboxPath}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryPath, JSON.stringify(data, null, 2), {
      encoding: "utf8", mode: 0o600, flag: "wx"
    });
    await chmod(temporaryPath, 0o600);
    await rename(temporaryPath, outboxPath);
    await chmod(outboxPath, 0o600);
  } catch {
    await rm(temporaryPath, { force: true }).catch(() => {});
    throw new Error("Agent pending-message journal could not be saved");
  }
}

export async function getPendingMessage(chatId) {
  if (chatId === undefined || chatId === null || String(chatId).length === 0) {
    throw new Error("A valid chat ID is required");
  }
  const data = await loadOutbox();
  return data[String(chatId)] || null;
}

export async function savePendingMessage({ chatId, sessionId = null, operation = "continue", idempotencyKey, message }) {
  if (chatId === undefined || chatId === null || String(chatId).length === 0) {
    throw new Error("A valid chat ID is required");
  }
  const record = { chatId: String(chatId), sessionId, operation, idempotencyKey, message, createdAt: Date.now() };
  if (!isValidRecord(record)) throw new Error("A valid pending message is required");
  const queuedWrite = writeQueue.then(async () => {
    const data = Object.assign(Object.create(null), await loadOutbox());
    const existing = data[record.chatId];
    if (existing && existing.idempotencyKey !== idempotencyKey) {
      throw new Error("A previous message is still pending for this chat");
    }
    data[record.chatId] = existing || record;
    await persistOutbox(data);
    cache = data;
  });
  writeQueue = queuedWrite.catch(() => {});
  await queuedWrite;
}

export async function removePendingMessage(chatId, expectedIdempotencyKey) {
  if (chatId === undefined || chatId === null || String(chatId).length === 0) {
    throw new Error("A valid chat ID is required");
  }
  const operation = writeQueue.then(async () => {
    const data = Object.assign(Object.create(null), await loadOutbox());
    const key = String(chatId);
    const existing = data[key];
    if (!existing || existing.idempotencyKey !== expectedIdempotencyKey) return false;
    delete data[key];
    await persistOutbox(data);
    cache = data;
    return true;
  });
  writeQueue = operation.catch(() => {});
  return operation;
}

export function getPendingMessageJournalPath() {
  return outboxPath;
}
