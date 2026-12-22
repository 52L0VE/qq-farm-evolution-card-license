var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var keepalive_policy_exports = {};
module.exports = __toCommonJS(keepalive_policy_exports);
const { classifyProtocolError, computeRefreshBackoff, REFRESH_BACKOFF_MS, EXPIRED_RETRY_BACKOFF_MS } = require("./recovery-policy");
const MINUTE_MS = 6e4;
const DAY_MS = 24 * 60 * MINUTE_MS;
const PREFLIGHT_TICK_MS = MINUTE_MS;
const PREFLIGHT_AHEAD_MS = 5 * MINUTE_MS;
const PREFLIGHT_MIN_INTERVAL_MS = MINUTE_MS;
const MAX_DAILY_PREFLIGHT_FAILURES = 8;
const MAX_CONSECUTIVE_PREFLIGHT_FAILURES = 3;
const PREFLIGHT_DAY_OFFSET_MS = 8 * 60 * MINUTE_MS;
function preflightDay(now) {
  return new Date(now + PREFLIGHT_DAY_OFFSET_MS).toISOString().slice(0, 10);
}
function msUntilNextPreflightDay(now) {
  const shifted = now + PREFLIGHT_DAY_OFFSET_MS;
  const next = (Math.floor(shifted / DAY_MS) + 1) * DAY_MS - PREFLIGHT_DAY_OFFSET_MS;
  return Math.max(1e3, next - now);
}
function credentialRemainingMs(credential, now) {
  const expiresAt = Number(credential?.expiresAt) || 0;
  return expiresAt > 0 ? expiresAt - now : void 0;
}
function isPreflightDue(credential, now, aheadMs = PREFLIGHT_AHEAD_MS) {
  const remaining = credentialRemainingMs(credential, now);
  return remaining === void 0 || remaining <= aheadMs;
}
function createPreflightGovernor(nowFn = Date.now) {
  const states = /* @__PURE__ */ new Map();
  function keyOf(accountId) {
    return String(accountId || "").trim();
  }
  function stateOf(accountId, at) {
    const key = keyOf(accountId);
    const now = Number.isFinite(at) ? Number(at) : nowFn();
    const date = preflightDay(now);
    const existing = states.get(key);
    if (existing && existing.date === date) return existing;
    const fresh = { date, failuresToday: 0, failures: 0, lastAttemptAt: 0, retryAt: 0 };
    states.set(key, fresh);
    return fresh;
  }
  return {
    canAttempt(accountId, now = nowFn()) {
      const state = stateOf(accountId, now);
      if (state.failuresToday >= MAX_DAILY_PREFLIGHT_FAILURES) return false;
      if (state.failures >= MAX_CONSECUTIVE_PREFLIGHT_FAILURES) return false;
      if (state.retryAt > now) return false;
      return !state.lastAttemptAt || now - state.lastAttemptAt >= PREFLIGHT_MIN_INTERVAL_MS;
    },
    recordAttempt(accountId, now = nowFn()) {
      stateOf(accountId, now).lastAttemptAt = now;
    },
    recordSuccess(accountId, now = nowFn()) {
      const state = stateOf(accountId, now);
      state.failures = 0;
      state.retryAt = 0;
    },
    recordFailure(accountId, error, now = nowFn(), remainingMs) {
      const state = stateOf(accountId, now);
      const info = classifyProtocolError(error);
      state.failuresToday += 1;
      state.failures += 1;
      state.lastAttemptAt = now;
      if (info.definitive) {
        state.failures = MAX_CONSECUTIVE_PREFLIGHT_FAILURES;
        state.retryAt = now + EXPIRED_RETRY_BACKOFF_MS;
        return { ...state };
      }
      state.retryAt = now + (remainingMs === void 0 ? REFRESH_BACKOFF_MS : computeRefreshBackoff(remainingMs, info));
      return { ...state };
    },
    snapshot(accountId, now = nowFn()) {
      return { ...stateOf(accountId, now) };
    },
    resetAccount(accountId) {
      states.delete(keyOf(accountId));
    },
    reset() {
      states.clear();
    }
  };
}
function nextPreflightDelayMs(state, now) {
  if (state.failuresToday >= MAX_DAILY_PREFLIGHT_FAILURES || state.failures >= MAX_CONSECUTIVE_PREFLIGHT_FAILURES) {
    return msUntilNextPreflightDay(now);
  }
  const gate = state.lastAttemptAt ? state.lastAttemptAt + PREFLIGHT_MIN_INTERVAL_MS : 0;
  const earliest = Math.max(state.retryAt || 0, gate);
  return earliest > now ? earliest - now : PREFLIGHT_TICK_MS;
}
function shouldRefreshAfterCodeFailure(error, hasRefreshToken) {
  if (!hasRefreshToken) return false;
  const info = classifyProtocolError(error);
  if (info.definitive || info.kind === "application_rejected") return false;
  const message = String(error?.message || error || "");
  return /ManualAuth rejected/i.test(message) || /服务端未返回\s*(?:新的?\s*)?[Cc]ode|response field 2 is missing/.test(message);
}
module.exports = {
  PREFLIGHT_TICK_MS,
  PREFLIGHT_AHEAD_MS,
  PREFLIGHT_MIN_INTERVAL_MS,
  MAX_DAILY_PREFLIGHT_FAILURES,
  MAX_CONSECUTIVE_PREFLIGHT_FAILURES,
  PREFLIGHT_DAY_OFFSET_MS,
  preflightDay,
  msUntilNextPreflightDay,
  credentialRemainingMs,
  isPreflightDue,
  createPreflightGovernor,
  nextPreflightDelayMs,
  shouldRefreshAfterCodeFailure
};
