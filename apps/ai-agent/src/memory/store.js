import { mkdir, readFile, rename, writeFile, chmod } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { homedir } from "node:os";
import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";

const storePath = resolve(
  env.agentSessionStorePath ||
  `${homedir()}/.local/state/ooosec-u2dpn/sessions.json`
);

let cache;
let writeQueue = Promise.resolve();

async function loadStore() {
  if (cache) return cache;

  try {
    const raw = await readFile(storePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Agent session store has an invalid structure");
    }
    cache = parsed;
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw new Error("Agent session store could not be read");
    }
    cache = {};
  }

  return cache;
}

async function persist(data) {
  await mkdir(dirname(storePath), { recursive: true, mode: 0o700 });
  await chmod(dirname(storePath), 0o700);

  const temporaryPath = `${storePath}.${randomUUID()}.tmp`;

  try {
    await writeFile(temporaryPath, JSON.stringify(data, null, 2), {
      encoding: "utf8",
      mode: 0o600,
      flag: "wx"
    });
    await chmod(temporaryPath, 0o600);
    await rename(temporaryPath, storePath);
    await chmod(storePath, 0o600);
  } catch {
    throw new Error("Agent session store could not be saved");
  }
}

function isValidSessionId(sessionId) {
  return (
    typeof sessionId === "string" &&
    sessionId.length > 0 &&
    sessionId.length <= 512 &&
    !/\s/.test(sessionId)
  );
}

export async function getSessionId(chatId) {
  if (chatId === undefined || chatId === null || String(chatId).length === 0) {
    throw new Error("A valid chat ID is required");
  }

  const data = await loadStore();
  const key = String(chatId);
  if (!Object.hasOwn(data, key)) return null;

  const value = data[key];
  if (value === null || value === undefined || typeof value !== "string") {
    return null;
  }
  if (!isValidSessionId(value)) {
    throw new Error("Agent session store contains an invalid session ID");
  }

  return value;
}

export async function setSessionId(chatId, sessionId) {
  if (chatId === undefined || chatId === null || String(chatId).length === 0) {
    throw new Error("A valid chat ID is required");
  }
  if (!isValidSessionId(sessionId)) {
    throw new Error("A valid session ID is required");
  }

  const operation = writeQueue.then(async () => {
    const data = Object.assign(Object.create(null), await loadStore());
    data[String(chatId)] = sessionId;
    await persist(data);
    cache = data;
  });

  writeQueue = operation.catch(() => {});
  await operation;
}

export async function removeSessionId(chatId) {
  if (chatId === undefined || chatId === null || String(chatId).length === 0) {
    throw new Error("A valid chat ID is required");
  }

  const operation = writeQueue.then(async () => {
    const data = Object.assign(Object.create(null), await loadStore());
    const key = String(chatId);
    if (!Object.hasOwn(data, key)) return;

    delete data[key];
    await persist(data);
    cache = data;
  });

  writeQueue = operation.catch(() => {});
  await operation;
}

export function getSessionStorePath() {
  return storePath;
}
