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
var credential_errors_exports = {};
module.exports = __toCommonJS(credential_errors_exports);
function isLoginBufferStageError(raw) {
  return String(raw || "").toLowerCase().includes("login_buffer failed");
}
function isDefinitiveWxCredentialError(raw) {
  const message = String(raw || "").toLowerCase();
  if (/\b40188\b/.test(message)) return true;
  if (message.includes("\u6388\u6743\u8303\u56F4") && (message.includes("\u5931\u6548") || message.includes("\u65E0\u6548") || message.includes("\u91CD\u65B0\u626B\u7801"))) return true;
  if (/code=-101\b/.test(message) && message.includes("credential response rejected") && !isLoginBufferStageError(message)) return true;
  if (message.includes("manualauth rejected")) return true;
  if (message.includes("40030") || message.includes("42007")) return true;
  if (/refresh[ _-]?token/.test(message) && (message.includes("-109") || message.includes("empty token"))) return true;
  return /(?:invalid|expired)\s+(?:refresh[ _-]*)?(?:token|credential)\b/.test(message) || /(?:refresh[ _-]*)?(?:token|credential)\s+(?:is\s+)?(?:expired|invalid)\b/.test(message) || /凭证已?(?:过期|失效)/.test(message);
}
function shouldRefreshForCodeError(raw) {
  const message = String(raw || "").toLowerCase();
  return message.includes("manualauth rejected") || message.includes("invalid scope") || message.includes("\u6388\u6743\u8303\u56F4") || message.includes("40188") || message.includes("40030") || message.includes("42007") || message.includes("credential expired") || message.includes("\u51ED\u8BC1\u5DF2\u5931\u6548");
}
function credentialResponseError(stage, data) {
  const source = data && typeof data === "object" ? data : {};
  const rawCode = source.code;
  const code = (typeof rawCode === "number" || typeof rawCode === "string" && /^-?\d+$/.test(rawCode)) && Number.isSafeInteger(Number(rawCode)) ? Number(rawCode) : null;
  const reason = code === 40188 ? "invalid scope" : "credential response rejected";
  const error = new Error(`WeChat ${stage} failed: code=${code ?? "unknown"} ${reason}`);
  error.wxStage = stage;
  error.wxCode = code;
  return error;
}
function sanitizeWxCredentialError(raw) {
  let message = String(raw?.message ?? raw ?? "").slice(0, 300);
  message = message.replace(/((?:access[_-]?token|refresh[_-]?token|login[_-]?buffer|token)\s*[=:]\s*)[^,\s;]+/gi, "$1[REDACTED]");
  message = message.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]");
  if (message.includes("ManualAuth rejected")) return "\u5FAE\u4FE1\u767B\u5F55\u51ED\u8BC1\u5DF2\u5931\u6548\uFF0C\u8BF7\u5728\u9762\u677F\u91CD\u65B0\u626B\u7801\u767B\u5F55";
  if (message.includes("40188") && message.toLowerCase().includes("invalid scope")) return "\u5FAE\u4FE1\u6388\u6743\u8303\u56F4\u5DF2\u5931\u6548\uFF0C\u9700\u8981\u91CD\u65B0\u626B\u7801\u6388\u6743";
  if (message.includes("socket read timeout") || message.includes("Unable to establish") || message.includes("invalid HTTP response")) {
    return "\u65E0\u6CD5\u8FDE\u63A5\u5FAE\u4FE1\u670D\u52A1\u5668\uFF08\u7F51\u7EDC\u6CE2\u52A8\uFF09\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5";
  }
  return message || "\u672A\u77E5\u7684\u5FAE\u4FE1\u51ED\u636E\u9519\u8BEF";
}
module.exports = {
  isDefinitiveWxCredentialError,
  isLoginBufferStageError,
  shouldRefreshForCodeError,
  credentialResponseError,
  sanitizeWxCredentialError
};
