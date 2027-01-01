import test from "node:test";
import assert from "node:assert/strict";

import {
  injectOpenRouterTrace,
  isOpenRouterEndpoint,
  normalizeSpanId,
  normalizeTraceId,
} from "../src/openrouter.ts";

const TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";
const SPAN_ID = "00f067aa0ba902b7";

test("normalizes only well-formed OpenTelemetry hex ids", () => {
  assert.equal(normalizeTraceId(TRACE_ID), TRACE_ID);
  assert.equal(normalizeTraceId(TRACE_ID.toUpperCase()), TRACE_ID);
  assert.equal(normalizeTraceId("workflow_12345"), undefined);
  assert.equal(normalizeTraceId(TRACE_ID.slice(0, 31)), undefined);
  assert.equal(normalizeTraceId(`${TRACE_ID}0`), undefined);
  assert.equal(normalizeSpanId(SPAN_ID), SPAN_ID);
  assert.equal(normalizeSpanId("not-a-span"), undefined);
  assert.equal(normalizeSpanId(SPAN_ID.slice(0, 15)), undefined);
});

test("recognizes OpenRouter by provider id or endpoint host", () => {
  assert.equal(isOpenRouterEndpoint({ provider: "openrouter" }), true);
  assert.equal(isOpenRouterEndpoint({ provider: "OpenRouter" }), true);
  assert.equal(isOpenRouterEndpoint({ baseUrl: "https://openrouter.ai/api/v1" }), true);
  assert.equal(isOpenRouterEndpoint({ url: "https://openrouter.ai/api/v1/chat/completions" }), true);
  assert.equal(isOpenRouterEndpoint({ provider: "quicksilver", baseUrl: "https://quicksilver.example/v1" }), false);
  assert.equal(isOpenRouterEndpoint({ provider: "local", baseUrl: "http://localhost:11434/v1" }), false);
  assert.equal(isOpenRouterEndpoint({}), false);
});

test("injects trace correlation without mutating the payload and preserves existing metadata", () => {
  const payload = { model: "openai/gpt-4o", messages: [], trace: { feature: "support", trace_id: "old" } };
  const result = injectOpenRouterTrace(payload, {
    traceId: TRACE_ID,
    parentSpanId: SPAN_ID,
    traceName: "omp-agent",
    sessionId: "session-1",
  });
  assert.ok(result);
  assert.notEqual(result, payload);
  assert.deepEqual(payload.trace, { feature: "support", trace_id: "old" });
  assert.notEqual(result.trace, payload.trace);
  assert.deepEqual(result.trace, {
    feature: "support",
    trace_id: TRACE_ID,
    parent_span_id: SPAN_ID,
    trace_name: "omp-agent",
    session_id: "session-1",
  });
});

test("injection skips optional fields and rejects non-object payloads", () => {
  const result = injectOpenRouterTrace({ model: "openai/gpt-4o" }, { traceId: TRACE_ID, parentSpanId: SPAN_ID });
  assert.deepEqual(result?.trace, { trace_id: TRACE_ID, parent_span_id: SPAN_ID });
  assert.equal(injectOpenRouterTrace("not-json-body", { traceId: TRACE_ID, parentSpanId: SPAN_ID }), undefined);
  assert.equal(injectOpenRouterTrace([], { traceId: TRACE_ID, parentSpanId: SPAN_ID }), undefined);
});
