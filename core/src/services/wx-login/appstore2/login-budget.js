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
var login_budget_exports = {};
module.exports = __toCommonJS(login_budget_exports);
const DEFAULT_LOGIN_BUDGET = 3;
const DEFAULT_LOGIN_WINDOW_MS = 10 * 6e4;
const MAX_TRACKED_ACCOUNTS = 4096;
function prune(uses, cutoff) {
  let drop = 0;
  while (drop < uses.length && uses[drop] <= cutoff) drop += 1;
  return drop ? uses.slice(drop) : uses;
}
function createLoginBudget(limit = DEFAULT_LOGIN_BUDGET, windowMs = DEFAULT_LOGIN_WINDOW_MS) {
  const buckets = /* @__PURE__ */ new Map();
  function bucketOf(accountId, now) {
    const key = String(accountId || "");
    let uses = buckets.get(key);
    if (!uses) {
      if (buckets.size >= MAX_TRACKED_ACCOUNTS) buckets.clear();
      uses = [];
      buckets.set(key, uses);
    }
    const cutoff = now - windowMs;
    const pruned = prune(uses, cutoff);
    if (pruned !== uses) buckets.set(key, pruned);
    return pruned;
  }
  return {
    limit,
    windowMs,
    /** 检查并占用一次额度。 */
    take(accountId, now = Date.now()) {
      if (!(limit > 0)) return { allowed: true, used: 0, retryAfterMs: 0 };
      const uses = bucketOf(accountId, now);
      if (uses.length < limit) {
        uses.push(now);
        return { allowed: true, used: uses.length, retryAfterMs: 0 };
      }
      const oldest = uses[0];
      return {
        allowed: false,
        used: uses.length,
        retryAfterMs: Math.max(1, oldest + windowMs - now)
      };
    },
    /** 只读查询，不消耗额度。 */
    peek(accountId, now = Date.now()) {
      if (!(limit > 0)) return { allowed: true, used: 0, retryAfterMs: 0 };
      const uses = bucketOf(accountId, now);
      const allowed = uses.length < limit;
      return {
        allowed,
        used: uses.length,
        retryAfterMs: allowed ? 0 : Math.max(1, uses[0] + windowMs - now)
      };
    },
    reset() {
      buckets.clear();
    }
  };
}
const loginBudget = createLoginBudget();
module.exports = {
  DEFAULT_LOGIN_BUDGET,
  DEFAULT_LOGIN_WINDOW_MS,
  MAX_TRACKED_ACCOUNTS,
  createLoginBudget,
  loginBudget
};
