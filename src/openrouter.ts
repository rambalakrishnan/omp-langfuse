/**
 * OpenRouter Broadcast correlation helpers.
 *
 * OpenRouter accepts a `trace` object in the outbound provider request body.
 * When `trace_id` (32 lowercase hex chars) and `parent_span_id` (16 lowercase
 * hex chars) match the OMP Langfuse trace/span, Broadcast's asynchronous
 * `generation` observation lands under the active OMP span instead of forming
 * a disconnected trace.
 */

export interface OpenRouterTraceCorrelation {
  traceId: string;
  parentSpanId: string;
  traceName?: string;
  sessionId?: string;
}

const TRACE_ID_RE = /^[0-9a-f]{32}$/;
const SPAN_ID_RE = /^[0-9a-f]{16}$/;

function nonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

/** Normalize a well-formed 32-char hex trace id; anything else is rejected. */
export function normalizeTraceId(value: unknown): string | undefined {
  const raw = nonEmptyString(value);
  if (!raw) {
    return undefined;
  }
  const normalized = raw.toLowerCase();
  return TRACE_ID_RE.test(normalized) ? normalized : undefined;
}

/** Normalize a well-formed 16-char hex span id; anything else is rejected. */
export function normalizeSpanId(value: unknown): string | undefined {
  const raw = nonEmptyString(value);
  if (!raw) {
    return undefined;
  }
  const normalized = raw.toLowerCase();
  return SPAN_ID_RE.test(normalized) ? normalized : undefined;
}

function hostnameOf(value: unknown): string | undefined {
  const raw = nonEmptyString(value);
  if (!raw) {
    return undefined;
  }
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return undefined;
  }
}

/** True only for OpenRouter provider ids or OpenRouter endpoint URLs. */
export function isOpenRouterEndpoint(options: {
  provider?: unknown;
  baseUrl?: unknown;
  url?: unknown;
}): boolean {
  const provider = nonEmptyString(options.provider)?.toLowerCase();
  if (provider === "openrouter") {
    return true;
  }
  for (const candidate of [options.baseUrl, options.url]) {
    const host = hostnameOf(candidate);
    if (host === "openrouter.ai" || host?.endsWith(".openrouter.ai")) {
      return true;
    }
  }
  return false;
}

/**
 * Return a replacement provider payload with OpenRouter trace correlation merged
 * into its `trace` object. The original payload is never mutated.
 */
export function injectOpenRouterTrace(
  payload: unknown,
  correlation: OpenRouterTraceCorrelation,
): Record<string, unknown> | undefined {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return undefined;
  }
  const record = payload as Record<string, unknown>;
  const existing = record.trace;
  const trace: Record<string, unknown> =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? { ...(existing as Record<string, unknown>) }
      : {};
  trace.trace_id = correlation.traceId;
  trace.parent_span_id = correlation.parentSpanId;
  if (correlation.traceName) {
    trace.trace_name = correlation.traceName;
  }
  if (correlation.sessionId) {
    trace.session_id = correlation.sessionId;
  }
  return { ...record, trace };
}
