import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";
import { getSessionId, removeSessionId, setSessionId } from "../memory/store.js";
import { getPendingMessage, removePendingMessage, savePendingMessage } from "../memory/outbox.js";
import { executeAgentTool, PRIVY_LIST_WALLETS_TOOL } from "../skills/registry.js";

const API_BASE = "https://api.openai.com/v1";
const REQUEST_TIMEOUT_MS = 120_000;
const chatQueues = new Map();

function headers(extra = {}) {
  if (!env.openaiKey) throw new Error("OpenAI API key is not configured");
  return {
    Authorization: `Bearer ${env.openaiKey}`,
    "OpenAI-Beta": "agents=v1",
    ...extra
  };
}

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: headers(options.headers),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });

  if (!response.ok) {
    let apiError = null;
    try {
      apiError = await response.clone().json();
    } catch {
      // Error bodies are not guaranteed to be JSON.
    }
    await response.body?.cancel().catch(() => {});

    const code = apiError?.error?.code || null;
    const error = new Error(
      `Agents API request failed: HTTP ${response.status}${code ? ` (${code})` : ""}`
    );
    error.status = response.status;
    error.code = code;
    throw error;
  }

  return response;
}

async function* readSSE(body) {
  if (!body) throw new Error("Agents API returned an empty stream");

  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });

      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || "";

      for (const block of blocks) {
        const data = block
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim())
          .join("\n");

        if (!data || data === "[DONE]") continue;

        try {
          yield JSON.parse(data);
        } catch {
          throw new Error("Agents API returned malformed stream data");
        }
      }

      if (done) break;
    }

    if (buffer.trim()) {
      const data = buffer
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
        .join("\n");

      if (data && data !== "[DONE]") {
        yield JSON.parse(data);
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function handleEvent(event, state) {
  // An idle session can accept another input; it is not a completed turn.
  if (event.type === "agent.session.idle") return;

  if (event.type === "agent.session.created") {
    const id = event.session?.id || event.session_id;
    if (id) state.sessionId = id;
  }

  if (event.type === "agent.session.turn.output_text.delta") {
    state.output += event.delta || "";
  }

  if (event.type === "agent.session.turn.output_text.done") {
    state.output = event.text || state.output;
  }

  if (event.type === "error") {
    const apiError =
      event.error && typeof event.error === "object" && !Array.isArray(event.error)
        ? event.error
        : event;
    const diagnosticFields = ["type", "code", "param", "status"];
    const details = diagnosticFields
      .filter((key) => {
        const value = apiError[key];
        return (
          (typeof value === "string" && value.length > 0 && value.length <= 100) ||
          (typeof value === "number" && Number.isFinite(value))
        );
      })
      .map((key) => `${key}=${String(apiError[key])}`);

    throw new Error(
      `Agents API stream reported an error${details.length ? ` (${details.join(", ")})` : ""}`
    );
  }

  if (
    event.type === "agent.session.failed" ||
    event.type === "agent.session.environment.failed"
  ) {
    throw new Error("Agent session failed");
  }

  if (
    event.type === "agent.session.turn.failed" &&
    event.turn?.subagent_id == null
  ) {
    throw new Error("Agent turn failed");
  }

  if (
    event.type === "agent.session.turn.cancelled" &&
    event.turn?.subagent_id == null
  ) {
    throw new Error("Agent turn was cancelled");
  }

  if (
    event.type === "agent.session.turn.completed" &&
    event.turn?.subagent_id == null
  ) {
    state.completed = true;
  }
}

async function submitToolResult(sessionId, action, outcome) {
  if (!action?.turn_id || !action?.call_id) {
    throw new Error("Agents API returned an incomplete function action");
  }

  const response = await apiRequest(
    `/agents/sessions/${encodeURIComponent(sessionId)}/events`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        events: [{
          type: "agent.session.input.tool_result",
          turn_id: action.turn_id,
          call_id: action.call_id,
          ...outcome
        }]
      })
    }
  );
  await response.body?.cancel().catch(() => {});
}

async function handleRequiredActions(event, state) {
  const actions = event.session?.required_actions || event.required_actions || [];
  if (!Array.isArray(actions) || actions.length === 0) return;

  for (const action of actions) {
    if (action?.type !== "function_call") continue;

    let outcome;
    try {
      const args = typeof action.arguments === "string"
        ? JSON.parse(action.arguments)
        : action.arguments;
      const result = await executeAgentTool(action.name, args);
      outcome = { success: true, output: JSON.stringify(result) };
    } catch {
      outcome = {
        success: false,
        error: "Privy wallet lookup failed or the function arguments were invalid."
      };
    }

    await submitToolResult(state.sessionId, action, outcome);
  }
}

async function consumeStream(response, state) {
  for await (const event of readSSE(response.body)) {
    handleEvent(event, state);

    if (state.sessionId && !state.sessionSaved) {
      await setSessionId(state.chatId, state.sessionId);
      state.sessionSaved = true;
    }

    if (event.type === "agent.session.requires_action") {
      await handleRequiredActions(event, state);
    }

    if (state.completed) break;
  }

  if (!state.completed) {
    throw new Error("Agents API stream ended before turn completion");
  }

  return state.output.trim();
}

async function createSession(message, chatId, { idempotencyKey = randomUUID(), persistPending = true } = {}) {
  if (!env.agentId) throw new Error("AGENT_UID is not configured");

  const state = {
    chatId,
    sessionId: null,
    sessionSaved: false,
    completed: false,
    output: ""
  };

  if (persistPending) {
    await savePendingMessage({ chatId, operation: "create", idempotencyKey, message });
  }

  const response = await apiRequest("/agents/sessions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      "Idempotency-Key": idempotencyKey
    },
    body: JSON.stringify({
      agent_id: env.agentId,
      environment: { type: "none" },
      input: message,
      stream: true,
      metadata: {
        application: "OOOSEC-U2DPN",
        chat_id: String(chatId)
      }
    })
  });

  const answer = await consumeStream(response, state);

  if (!state.sessionId || !state.sessionSaved) {
    throw new Error("Agent session ID was not saved");
  }

  if (!answer) throw new Error("Agent returned an empty response");
  if (persistPending) await removePendingMessage(chatId, idempotencyKey);
  return answer;
}

async function continueSession(sessionId, message, chatId, { idempotencyKey = randomUUID(), persistPending = true, allowSessionRecovery = true } = {}) {
  const state = {
    chatId,
    sessionId,
    sessionSaved: true,
    completed: false,
    output: ""
  };

  let streamResponse;
  try {
    streamResponse = await apiRequest(
      `/agents/sessions/${encodeURIComponent(sessionId)}/events?stream=true`,
      {
        method: "GET",
        headers: { Accept: "text/event-stream" }
      }
    );
  } catch (error) {
    // A missing events endpoint alone is insufficient proof that the session is gone.
    if (!allowSessionRecovery || error.status !== 404 || error.code !== "not_found_error") throw error;

    let sessionResponse;
    try {
      sessionResponse = await apiRequest(
        `/agents/sessions/${encodeURIComponent(sessionId)}`,
        { method: "GET", headers: { Accept: "application/json" } }
      );
    } catch (sessionError) {
      if (sessionError.status === 404 && sessionError.code === "not_found_error") {
        await removeSessionId(chatId);
        return createSession(message, chatId);
      }
      throw sessionError;
    }

    await sessionResponse.body?.cancel().catch(() => {});
    throw error;
  }

  if (persistPending) {
    try {
      await savePendingMessage({ chatId, sessionId, idempotencyKey, message });
    } catch (error) {
      await streamResponse.body?.cancel().catch(() => {});
      throw error;
    }
  }

  let submitResponse;
  try {
    submitResponse = await apiRequest(
      `/agents/sessions/${encodeURIComponent(sessionId)}/events`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey
        },
        body: JSON.stringify({
          events: [{
            type: "agent.session.input.message",
            input: [{
              role: "user",
              content: [{ type: "input_text", text: message }]
            }]
          }]
        })
      }
    );
  } catch (error) {
    // The POST failed before streaming could be consumed; release the pending GET.
    await streamResponse.body?.cancel().catch(() => {});
    throw error;
  }

  await submitResponse.body?.cancel().catch(() => {});

  const answer = await consumeStream(streamResponse, state);
  if (!answer) throw new Error("Agent returned an empty response");

  if (persistPending) await removePendingMessage(chatId, idempotencyKey);
  return answer;
}

async function askAIForChat(message, chatId) {
  const pending = await getPendingMessage(chatId);
  if (pending) {
    // Reuse the original message and key; never submit a newer message first.
    if (pending.operation === "create") {
      await createSession(pending.message, chatId, {
        idempotencyKey: pending.idempotencyKey,
        persistPending: false
      });
    } else {
      await continueSession(pending.sessionId, pending.message, chatId, {
        idempotencyKey: pending.idempotencyKey,
        persistPending: false,
        allowSessionRecovery: false
      });
    }
    await removePendingMessage(chatId, pending.idempotencyKey);
  }

  const existingSession = await getSessionId(chatId);

  if (existingSession) {
    return continueSession(existingSession, message, chatId);
  }

  return createSession(message, chatId);
}

export async function askAI(message, chatId = "default") {
  if (typeof message !== "string" || !message.trim()) {
    throw new Error("A non-empty message is required");
  }

  const key = String(chatId);
  const previous = chatQueues.get(key) || Promise.resolve();

  const current = previous
    .catch(() => {})
    .then(() => askAIForChat(message.trim(), key));

  chatQueues.set(key, current);

  try {
    return await current;
  } finally {
    if (chatQueues.get(key) === current) {
      chatQueues.delete(key);
    }
  }
}
