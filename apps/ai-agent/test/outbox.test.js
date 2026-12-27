import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const tempDir = await mkdtemp(join(tmpdir(), "ooosec-outbox-test-"));
process.env.AGENT_SESSION_STORE_PATH = join(tempDir, "sessions.json");
const modulePath = fileURLToPath(new URL("../src/memory/outbox.js", import.meta.url));
const outbox = await import("../src/memory/outbox.js");
const record = {
  chatId: "chat-outbox", sessionId: "session_outbox_123", operation: "continue",
  idempotencyKey: "123e4567-e89b-42d3-a456-426614174000",
  message: "private test message"
};

after(async () => rm(tempDir, { recursive: true, force: true }));

test("сохраняет pending message с закрытыми правами и читает его после нового процесса", async () => {
  await outbox.savePendingMessage(record);
  const path = outbox.getPendingMessageJournalPath();
  const saved = await outbox.getPendingMessage(record.chatId);
  assert.deepEqual(saved, { ...record, createdAt: saved.createdAt });
  assert.equal((await stat(path)).mode & 0o777, 0o600);
  assert.equal((await stat(tempDir)).mode & 0o777, 0o700);
  const moduleUrl = JSON.stringify(pathToFileURL(modulePath).href);
  const child = spawnSync(process.execPath, ["--input-type=module", "-e",
    `const box = await import(${moduleUrl}); const item = await box.getPendingMessage("chat-outbox"); process.stdout.write(JSON.stringify(item));`
  ], { encoding: "utf8", env: { ...process.env, AGENT_SESSION_STORE_PATH: join(tempDir, "sessions.json") } });
  assert.equal(child.status, 0, child.stderr);
  const childResult = JSON.parse(child.stdout.trim().split("\n").at(-1));
  assert.equal(childResult.idempotencyKey, record.idempotencyKey);
  assert.equal(childResult.message, record.message);
});

test("не перезаписывает другой pending и удаляет запись только с ожидаемым ключом", async () => {
  await assert.rejects(outbox.savePendingMessage({ ...record, idempotencyKey: "different-idempotency-key-1234" }), /previous message is still pending/);
  assert.equal(await outbox.removePendingMessage(record.chatId, "wrong-key"), false);
  assert.ok(await outbox.getPendingMessage(record.chatId));
  assert.equal(await outbox.removePendingMessage(record.chatId, record.idempotencyKey), true);
  assert.equal(await outbox.getPendingMessage(record.chatId), null);
});

test("отклоняет повреждённый журнал и не перезаписывает исходный файл", async () => {
  const path = outbox.getPendingMessageJournalPath();
  const original = "{broken-json";
  await writeFile(path, original, { mode: 0o600 });
  const moduleUrl = JSON.stringify(pathToFileURL(modulePath).href);
  const child = spawnSync(process.execPath, ["--input-type=module", "-e",
    `const box = await import(${moduleUrl}); await box.getPendingMessage("chat-outbox");`
  ], { encoding: "utf8", env: { ...process.env, AGENT_SESSION_STORE_PATH: join(tempDir, "sessions.json") } });
  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /pending-message journal could not be read/);
  assert.equal(await readFile(path, "utf8"), original);
});
