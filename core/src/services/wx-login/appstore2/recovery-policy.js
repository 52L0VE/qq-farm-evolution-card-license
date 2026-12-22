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
var recovery_policy_exports = {};
module.exports = __toCommonJS(recovery_policy_exports);
const APPLICATION_REJECTED = -14;
const TICKET_REJECTED = -10;
const ACCESS_REJECTED_CODES = [-101, 40014, 42001];
const REFRESH_REJECTED_CODES = [-109, 42007, 40030, 42002];
const SCOPE_REJECTED_CODE = 40188;
const FRESH_SESSION_WINDOW_MS = 2 * 6e4;
const CODE_REPAIR_BACKOFF_MS = 5 * 6e4;
const REFRESH_BACKOFF_MS = 5 * 6e4;
const EXPIRED_RETRY_BACKOFF_MS = 15 * 6e4;
const MIN_BACKOFF_MS = 3e4;
function extractCode(message) {
  const matched = /(?:errorcode|retcode|errcode|ret|code)\s*[=:]\s*(-?\d+)/i.exec(message);
  if (matched) {
    const parsed = Number(matched[1]);
    if (Number.isFinite(parsed)) return parsed;
  }
  const http = /HTTP\s+(\d{3})/i.exec(message);
  if (http) {
    const parsed = Number(http[1]);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}
function kindOfCode(code) {
  if (code === null) return null;
  if (code === APPLICATION_REJECTED) return "application_rejected";
  if (code === TICKET_REJECTED) return "ticket_rejected";
  if (code === SCOPE_REJECTED_CODE) return "scope_rejected";
  if (ACCESS_REJECTED_CODES.includes(code)) return "access_rejected";
  if (REFRESH_REJECTED_CODES.includes(code)) return "refresh_rejected";
  return null;
}
function looksRevoked(message) {
  const text = String(message || "").toLowerCase().replace(/[_-]/g, " ");
  if (/invalid\s*scope/.test(text) && text.includes("40188")) return true;
  if (/relogin|re login|重新登录|重新授权|重新扫码/.test(text)) return true;
  const invalid = /invalid|expired|revoked|无效|过期|失效/.test(text);
  const refreshToken = /refresh\s*token|刷新令牌/.test(text);
  return invalid && refreshToken;
}
function classifyProtocolError(error) {
  const message = String(error && error.message || error || "");
  const code = extractCode(message);
  let kind = kindOfCode(code);
  if (!kind) kind = looksRevoked(message) ? "refresh_rejected" : "transient";
  const definitive = kind === "refresh_rejected" || kind === "scope_rejected";
  const businessRejected = kind === "application_rejected" || kind === "ticket_rejected";
  return {
    kind,
    code,
    message,
    definitive,
    needsRescan: definitive,
    retryable: !definitive,
    businessRejected
  };
}
function isBusinessResponseRejection(error) {
  return classifyProtocolError(error).businessRejected;
}
function isApplicationRequestRejection(error) {
  return classifyProtocolError(error).kind === "application_rejected";
}
function shouldRepairAfterApplicationRejection(error, lastSuccessAt, now = Date.now(), freshSessionWindow = FRESH_SESSION_WINDOW_MS) {
  if (!isApplicationRequestRejection(error)) return false;
  if (freshSessionWindow <= 0) return true;
  const last = Number(lastSuccessAt) || 0;
  if (!last) return true;
  return now - last >= freshSessionWindow;
}
function computeRefreshBackoff(remainingMs, info) {
  if (info?.definitive) return 0;
  const remaining = Number(remainingMs);
  if (!Number.isFinite(remaining) || remaining <= 0) return EXPIRED_RETRY_BACKOFF_MS;
  return Math.min(REFRESH_BACKOFF_MS, Math.max(MIN_BACKOFF_MS, Math.floor(remaining / 2)));
}
module.exports = {
  FRESH_SESSION_WINDOW_MS,
  CODE_REPAIR_BACKOFF_MS,
  REFRESH_BACKOFF_MS,
  EXPIRED_RETRY_BACKOFF_MS,
  MIN_BACKOFF_MS,
  classifyProtocolError,
  isBusinessResponseRejection,
  isApplicationRequestRejection,
  looksRevoked,
  shouldRepairAfterApplicationRejection,
  computeRefreshBackoff
};
