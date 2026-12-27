import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tempDir = await mkdtemp(join(tmpdir(), "ooosec-agent-test-"));
process.env.AGENT_SESSION_STORE_PATH = join(tempDir, "sessions.json");
process.env.OPENAI_API_KEY = "mock-test-key";
process.env.AGENT_UID ||= "agent_mock_test";

const { askAI } = await import("../src/ai/openai.js");
const { setSessionId, getSessionId } = await import("../src/memory/store.js");
const { getPendingMessage, removePendingMessage } = await import("../src/memory/outbox.js");
const originalFetch = globalThis.fetch;

after(async () => {
  globalThis.fetch = originalFetch;
  await rm(tempDir, { recursive: true, force: true });
});

function sse(events, { keepOpen = false, onCancel = () => {} } = {}) {
  const encoder = new TextEncoder();
  const payload = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(payload));
      if (!keepOpen) controller.close();
    },
    cancel() {
      onCancel();
    }
  });

  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/event-stream" }
  });
}

test("создаёт сессию и продолжает её без реальной сети", async () => {
  const calls = [];
  const sessionId = "session_mock_123";
  let createStreamCancelled = false;
  let continueStreamCancelled = false;

  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || "GET";
    calls.push({ url: String(url), method, body: options.body });

    if (method === "POST" && String(url).endsWith("/agents/sessions")) {
      return sse([
        { type: "agent.session.idle" },
        {
          type: "agent.session.created",
          session: { id: sessionId }
        },
        {
          type: "agent.session.turn.output_text.done",
          text: "Mock response: session created"
        },
        {
          type: "agent.session.turn.completed",
          turn: { subagent_id: null }
        }
      ], { keepOpen: true, onCancel: () => { createStreamCancelled = true; } });
    }

    if (method === "GET" && String(url).includes(`/agents/sessions/${sessionId}/events`)) {
      return sse([
        { type: "agent.session.idle" },
        {
          type: "agent.session.turn.output_text.done",
          text: "Mock response: session continued"
        },
        {
          type: "agent.session.turn.completed",
          turn: { subagent_id: null }
        }
      ], { keepOpen: true, onCancel: () => { continueStreamCancelled = true; } });
    }

    if (method === "POST" && String(url).endsWith(`/agents/sessions/${sessionId}/events`)) {
      const payload = JSON.parse(options.body);
      assert.equal(payload.events[0].type, "agent.session.input.message");
      assert.equal(payload.events[0].input[0].content[0].text, "second message");
      return new Response("{}", { status: 200 });
    }

    throw new Error(`Unexpected mock request: ${method} ${url}`);
  };

  const first = await askAI("first message", "telegram-chat-100");
  assert.equal(first, "Mock response: session created");

  const second = await askAI("second message", "telegram-chat-100");
  assert.equal(second, "Mock response: session continued");

  assert.equal(calls.length, 3);
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[1].method, "GET");
  assert.equal(calls[2].method, "POST");
  assert.equal(createStreamCancelled, true, "create SSE stream should be cancelled after turn completion");
  assert.equal(continueStreamCancelled, true, "continue SSE stream should be cancelled after turn completion");

  const createPayload = JSON.parse(calls[0].body);
  assert.equal(createPayload.agent_id, process.env.AGENT_UID);
  assert.equal(createPayload.stream, true);

  console.log("Mock session lifecycle: CREATE -> CONTINUE -> OK");
});

test("закрывает SSE-поток, если отправка сообщения завершилась HTTP-ошибкой", async () => {
  const sessionId = "session_mock_123";
  let streamCancelled = false;
  const calls = [];

  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || "GET";
    calls.push({ method, url: String(url) });

    if (method === "GET" && String(url).includes(`/agents/sessions/${sessionId}/events`)) {
      return sse([], { keepOpen: true, onCancel: () => { streamCancelled = true; } });
    }

    if (method === "POST" && String(url).endsWith(`/agents/sessions/${sessionId}/events`)) {
      return new Response("request rejected", { status: 503 });
    }

    throw new Error(`Unexpected mock request: ${method} ${url}`);
  };

  await assert.rejects(
    askAI("message after session", "telegram-chat-100"),
    /Agents API request failed: HTTP 503/
  );

  assert.deepEqual(calls.map((call) => call.method), ["GET", "POST"]);
  assert.equal(streamCancelled, true, "pending SSE stream must be cancelled after POST failure");
});

test("создаёт новую сессию только после подтверждённого отсутствия старой", async () => {
  const chatId = "telegram-chat-missing";
  const oldSessionId = "session_missing_404";
  const newSessionId = "session_recreated_200";
  const calls = [];

  await setSessionId(chatId, oldSessionId);
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || "GET";
    const path = new URL(String(url)).pathname;
    calls.push({ method, path });

    if (method === "GET" && path.endsWith(`/sessions/${oldSessionId}/events`)) {
      return Response.json({ error: { code: "not_found_error", message: "Session not found" } }, { status: 404 });
    }
    if (method === "GET" && path.endsWith(`/sessions/${oldSessionId}`)) {
      return Response.json({ error: { code: "not_found_error", message: "Session not found" } }, { status: 404 });
    }
    if (method === "POST" && path.endsWith("/agents/sessions")) {
      return sse([
        { type: "agent.session.created", session: { id: newSessionId } },
        { type: "agent.session.turn.output_text.done", text: "Recovered with a new session" },
        { type: "agent.session.turn.completed", turn: { subagent_id: null } }
      ]);
    }
    throw new Error(`Unexpected mock request: ${method} ${path}`);
  };

  assert.equal(await askAI("current message", chatId), "Recovered with a new session");
  assert.deepEqual(calls.map(({ method }) => method), ["GET", "GET", "POST"]);
  assert.equal(await getSessionId(chatId), newSessionId);
});

test("не сбрасывает сохранённую сессию при временной ошибке проверки", async () => {
  const chatId = "telegram-chat-temporary";
  const oldSessionId = "session_keep_503";
  const calls = [];

  await setSessionId(chatId, oldSessionId);
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || "GET";
    const path = new URL(String(url)).pathname;
    calls.push({ method, path });

    if (method === "GET" && path.endsWith(`/sessions/${oldSessionId}/events`)) {
      return Response.json({ error: { code: "not_found_error" } }, { status: 404 });
    }
    if (method === "GET" && path.endsWith(`/sessions/${oldSessionId}`)) {
      return Response.json({ error: { code: "server_error" } }, { status: 503 });
    }
    throw new Error(`Unexpected mock request: ${method} ${path}`);
  };

  await assert.rejects(askAI("do not duplicate", chatId), /HTTP 503/);
  assert.deepEqual(calls.map(({ method }) => method), ["GET", "GET"]);
  assert.equal(await getSessionId(chatId), oldSessionId);
});

test("не сбрасывает сессию, если ошибка 404 не содержит not_found_error", async () => {
  const chatId = "telegram-chat-unclassified";
  const oldSessionId = "session_unclassified_404";
  const calls = [];

  await setSessionId(chatId, oldSessionId);
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || "GET";
    calls.push(method);
    return Response.json({ error: { code: "invalid_request_error" } }, { status: 404 });
  };

  await assert.rejects(askAI("keep state", chatId), /HTTP 404/);
  assert.deepEqual(calls, ["GET"]);
  assert.equal(await getSessionId(chatId), oldSessionId);
});

test("повторяет неоднозначный POST с тем же Idempotency-Key и исходным сообщением", async () => {
  const chatId = "telegram-chat-idempotency";
  const sessionId = "session_idempotency_123";
  const firstMessage = "original message that may have been accepted";
  const calls = [];
  let postAttempts = 0;

  await setSessionId(chatId, sessionId);
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || "GET";
    const path = new URL(String(url)).pathname;
    const key = new Headers(options.headers).get("Idempotency-Key");
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ method, path, key, body });

    if (method === "GET" && path.endsWith(`/sessions/${sessionId}/events`)) {
      return sse([
        { type: "agent.session.turn.output_text.done", text: postAttempts === 0 ? "replayed prior answer" : "current answer" },
        { type: "agent.session.turn.completed", turn: { subagent_id: null } }
      ], { keepOpen: true });
    }

    if (method === "POST" && path.endsWith(`/sessions/${sessionId}/events`)) {
      postAttempts += 1;
      if (postAttempts === 1) throw new Error("simulated connection loss after request dispatch");
      return new Response("{}", { status: 200 });
    }
    throw new Error(`Unexpected mock request: ${method} ${path}`);
  };

  await assert.rejects(askAI(firstMessage, chatId), /simulated connection loss/);
  const pending = await getPendingMessage(chatId);
  assert.ok(pending);
  assert.equal(pending.message, firstMessage);
  assert.equal(pending.sessionId, sessionId);
  assert.match(pending.idempotencyKey, /^[0-9a-f-]{36}$/i);

  assert.equal(await askAI("next message", chatId), "current answer");
  const retryPosts = calls.filter((call) => call.method === "POST");
  assert.equal(retryPosts.length, 3);
  assert.equal(retryPosts[0].key, pending.idempotencyKey);
  assert.equal(retryPosts[1].key, pending.idempotencyKey);
  assert.deepEqual(retryPosts[0].body, retryPosts[1].body);
  assert.equal(retryPosts[1].body.events[0].input[0].content[0].text, firstMessage);
  assert.notEqual(retryPosts[2].key, pending.idempotencyKey);
  assert.equal(retryPosts[2].body.events[0].input[0].content[0].text, "next message");
  assert.equal(await getPendingMessage(chatId), null);
});

test("не отправляет новое сообщение, пока повторная отправка pending завершилась ошибкой", async () => {
  const chatId = "telegram-chat-pending-block";
  const sessionId = "session_pending_block";
  const calls = [];
  await setSessionId(chatId, sessionId);

  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || "GET";
    const path = new URL(String(url)).pathname;
    calls.push({ method, path, key: new Headers(options.headers).get("Idempotency-Key") });
    if (method === "GET" && path.endsWith(`/sessions/${sessionId}/events`)) return sse([]);
    if (method === "POST" && path.endsWith(`/sessions/${sessionId}/events`)) {
      return new Response(JSON.stringify({ error: { code: "server_error" } }), { status: 503 });
    }
    throw new Error(`Unexpected mock request: ${method} ${path}`);
  };

  await assert.rejects(askAI("first uncertain message", chatId), /HTTP 503/);
  const pendingBefore = await getPendingMessage(chatId);
  assert.ok(pendingBefore);
  calls.length = 0;

  await assert.rejects(askAI("do not overtake pending", chatId), /HTTP 503/);
  assert.deepEqual(calls.map((call) => call.method), ["GET", "POST"]);
  assert.equal(calls[1].key, pendingBefore.idempotencyKey);
  assert.equal((await getPendingMessage(chatId)).message, "first uncertain message");
});

test("повторяет неоднозначное создание сессии с тем же ключом", async () => {
  const chatId = "telegram-chat-create-idempotency";
  const message = "initial message that may have been accepted";
  const sessionId = "session_created_idempotently";
  const calls = [];
  let createAttempts = 0;

  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || "GET";
    const path = new URL(String(url)).pathname;
    const key = new Headers(options.headers).get("Idempotency-Key");
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ method, path, key, body });
    if (method === "POST" && path.endsWith("/agents/sessions")) {
      createAttempts += 1;
      if (createAttempts === 1) throw new Error("simulated create connection loss");
      return sse([
        { type: "agent.session.created", session: { id: sessionId } },
        { type: "agent.session.turn.output_text.done", text: "created after replay" },
        { type: "agent.session.turn.completed", turn: { subagent_id: null } }
      ]);
    }
    if (method === "GET" && path.endsWith(`/sessions/${sessionId}/events`)) {
      return sse([
        { type: "agent.session.turn.output_text.done", text: "current answer" },
        { type: "agent.session.turn.completed", turn: { subagent_id: null } }
      ], { keepOpen: true });
    }
    if (method === "POST" && path.endsWith(`/sessions/${sessionId}/events`)) return new Response("{}", { status: 200 });
    throw new Error(`Unexpected mock request: ${method} ${path}`);
  };

  await assert.rejects(askAI(message, chatId), /simulated create connection loss/);
  const pending = await getPendingMessage(chatId);
  assert.equal(pending.operation, "create");
  assert.equal(pending.sessionId, null);
  assert.equal(pending.message, message);

  assert.equal(await askAI("next message", chatId), "current answer");
  const createPosts = calls.filter((call) => call.method === "POST" && call.path.endsWith("/agents/sessions"));
  assert.equal(createPosts.length, 2);
  assert.equal(createPosts[0].key, pending.idempotencyKey);
  assert.equal(createPosts[1].key, pending.idempotencyKey);
  assert.deepEqual(createPosts[0].body, createPosts[1].body);
  assert.equal(createPosts[1].body.input, message);
  assert.equal(await getPendingMessage(chatId), null);
  assert.equal(await getSessionId(chatId), sessionId);
});

test("не создаёт новую сессию, если pending-сессия стала недоступна", async () => {
  const chatId = "telegram-chat-pending-404";
  const sessionId = "session_pending_404";
  const calls = [];
  await setSessionId(chatId, sessionId);
  let firstPost = true;

  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || "GET";
    const path = new URL(String(url)).pathname;
    calls.push({ method, path });
    if (method === "GET" && path.endsWith(`/sessions/${sessionId}/events`)) {
      if (firstPost) return sse([], { keepOpen: true });
      return Response.json({ error: { code: "not_found_error" } }, { status: 404 });
    }
    if (method === "POST" && path.endsWith(`/sessions/${sessionId}/events`)) {
      firstPost = false;
      throw new Error("ambiguous dispatch");
    }
    throw new Error(`Unexpected mock request: ${method} ${path}`);
  };

  await assert.rejects(askAI("uncertain input", chatId), /ambiguous dispatch/);
  const pending = await getPendingMessage(chatId);
  assert.ok(pending);
  calls.length = 0;
  await assert.rejects(askAI("do not recreate", chatId), /HTTP 404/);
  assert.deepEqual(calls.map((call) => call.method), ["GET"]);
  assert.equal((await getPendingMessage(chatId)).idempotencyKey, pending.idempotencyKey);
  assert.equal(await getSessionId(chatId), sessionId);
});

test("диагностирует SSE error по безопасным полям без текста сообщения", async () => {
  const chatId = "test-sse-diagnostic";
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || "GET";
    if (method === "POST" && String(url).endsWith("/agents/sessions")) {
      return sse([{
        type: "error",
        error: {
          type: "invalid_request_error",
          code: "invalid_agent_id",
          param: "agent_id",
          message: "SENSITIVE_DETAIL_MUST_NOT_BE_EXPOSED"
        }
      }]);
    }
    throw new Error("Unexpected mock request");
  };

  await assert.rejects(askAI("diagnostic test", chatId), (error) => {
    assert.match(error.message, /type=invalid_request_error/);
    assert.match(error.message, /code=invalid_agent_id/);
    assert.match(error.message, /param=agent_id/);
    assert.doesNotMatch(error.message, /SENSITIVE_DETAIL_MUST_NOT_BE_EXPOSED/);
    return true;
  });

  const pending = await getPendingMessage(chatId);
  if (pending) await removePendingMessage(chatId, pending.idempotencyKey);
});
