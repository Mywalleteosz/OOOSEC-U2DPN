import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const tempDir = await mkdtemp(join(tmpdir(), "ooosec-session-store-test-"));
const storePath = join(tempDir, "sessions.json");
process.env.AGENT_SESSION_STORE_PATH = storePath;

const modulePath = fileURLToPath(new URL("../src/memory/store.js", import.meta.url));
const { getSessionId, setSessionId } = await import("../src/memory/store.js");

after(async () => {
  await rm(tempDir, { recursive: true, force: true });
});

function runFreshProcess(code) {
  return spawnSync(process.execPath, ["--input-type=module", "-e", code], {
    encoding: "utf8",
    env: { ...process.env, AGENT_SESSION_STORE_PATH: storePath }
  });
}

test("сохраняет session ID и читает его после нового процесса", async () => {
  await setSessionId("chat-persist", "session_persist_123");
  const moduleUrl = JSON.stringify(pathToFileURL(modulePath).href);
  const child = runFreshProcess(
    `const store = await import(${moduleUrl});
     process.stdout.write(String(await store.getSessionId("chat-persist")));`
  );

  assert.equal(child.status, 0, child.stderr);
  assert.match(child.stdout, /session_persist_123$/);
});

test("отклоняет пробельные символы в session ID", async () => {
  await assert.rejects(setSessionId("chat-invalid", "session with spaces"), /valid session ID/);
  await assert.rejects(setSessionId("chat-invalid", "session\twith-tab"), /valid session ID/);
});

test("не принимает некорректный session ID из существующего хранилища", async () => {
  await writeFile(storePath, JSON.stringify({ "chat-corrupt-value": "session with spaces" }));
  const moduleUrl = JSON.stringify(pathToFileURL(modulePath).href);
  const child = runFreshProcess(
    `const store = await import(${moduleUrl});
     await store.getSessionId("chat-corrupt-value");`
  );

  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /invalid session ID/);
});

test("отклоняет повреждённый JSON и сохраняет исходный файл", async () => {
  const original = "{not-valid-json";
  await writeFile(storePath, original);
  const moduleUrl = JSON.stringify(pathToFileURL(modulePath).href);
  const child = runFreshProcess(
    `const store = await import(${moduleUrl});
     await store.getSessionId("chat-any");`
  );

  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /Agent session store could not be read/);
  assert.equal(await readFile(storePath, "utf8"), original);
});

test("отклоняет массив вместо объекта и не перезаписывает файл", async () => {
  const original = "[\"unexpected\"]";
  await writeFile(storePath, original);
  const moduleUrl = JSON.stringify(pathToFileURL(modulePath).href);
  const child = runFreshProcess(
    `const store = await import(${moduleUrl});
     await store.getSessionId("chat-any");`
  );

  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /Agent session store could not be read/);
  assert.equal(await readFile(storePath, "utf8"), original);
});
