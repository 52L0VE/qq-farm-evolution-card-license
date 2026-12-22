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
var session_cache_exports = {};
module.exports = __toCommonJS(session_cache_exports);
var import_node_crypto = require("node:crypto");
const DEFAULT_SESSION_TTL_MS = 20 * 6e4;
const MAX_ENTRIES = 64;
const entries = /* @__PURE__ */ new Map();
function digest(loginBuffer) {
  return (0, import_node_crypto.createHash)("sha256").update(String(loginBuffer || "")).digest("hex");
}
function sessionCacheKey(loginBuffer, appId) {
  return `${digest(loginBuffer)}|${String(appId || "")}`;
}
function getCachedSession(key, now = Date.now(), ttlMs = DEFAULT_SESSION_TTL_MS) {
  const entry = entries.get(key);
  if (!entry) return null;
  if (now - entry.storedAt >= ttlMs) {
    entries.delete(key);
    return null;
  }
  entry.hits += 1;
  return entry.session;
}
function hasBytes(value) {
  return Buffer.isBuffer(value) && value.length > 0;
}
function setCachedSession(key, session, now = Date.now()) {
  if (typeof key !== "string" || !key) return;
  if (!session || !hasBytes(session.sendKey) || !hasBytes(session.recvKey) || !hasBytes(session.ticket) || !hasBytes(session.psk)) return;
  if (entries.has(key)) {
    entries.delete(key);
  } else if (entries.size >= MAX_ENTRIES) {
    const oldest = entries.keys().next();
    if (!oldest.done) entries.delete(oldest.value);
  }
  entries.set(key, { session, storedAt: now, hits: 0 });
}
function invalidateCachedSession(key) {
  entries.delete(key);
}
function clearSessionCache() {
  entries.clear();
}
function sessionCacheStats() {
  return { size: entries.size, keys: [...entries.keys()] };
}
module.exports = {
  DEFAULT_SESSION_TTL_MS,
  MAX_ENTRIES,
  sessionCacheKey,
  getCachedSession,
  setCachedSession,
  invalidateCachedSession,
  clearSessionCache,
  sessionCacheStats
};
