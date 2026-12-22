var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var callback_probe_exports = {};
__export(callback_probe_exports, {
  probeCallback: () => probeCallback
});
module.exports = __toCommonJS(callback_probe_exports);
var import_http = require("./http");
async function probeCallback(channel, url, timeoutMs, attempts, evaluate, baseJar = null) {
  let failureStatus = 0;
  for (const attempt of attempts) {
    const jar = baseJar ? baseJar.clone() : new import_http.CookieJar();
    let res;
    try {
      res = await (0, import_http.httpRequest)(attempt.url || url, jar, {
        timeout: timeoutMs,
        followRedirects: attempt.followRedirects ?? true,
        headers: attempt.headers
      });
    } catch (error) {
      console.warn("[wx-login-diag] oauth_callback attempt", {
        channel,
        attempt: attempt.name,
        error: String(error?.message || error).slice(0, 160)
      });
      continue;
    }
    const text = res.body.toString("utf8");
    const ok = res.status >= 200 && res.status < 400;
    const value = ok ? evaluate(res, jar) : null;
    let bizCode = null;
    if (text.trim().startsWith("{")) {
      try {
        const parsed = JSON.parse(text);
        if (typeof parsed?.code === "number" && Number.isFinite(parsed.code)) bizCode = parsed.code;
      } catch {
        bizCode = null;
      }
    }
    console.warn("[wx-login-diag] oauth_callback attempt", {
      channel,
      attempt: attempt.name,
      status: res.status,
      bizCode,
      cookies: [...jar.entries(new URL(attempt.url || url).hostname).keys()],
      ok: value !== null,
      body: value === null ? text.slice(0, 180).replace(/\s+/g, " ") : ""
    });
    if (value !== null) return { ok: true, status: res.status, value, attempt: attempt.name };
    if (!failureStatus) failureStatus = res.status;
  }
  return { ok: false, status: failureStatus };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  probeCallback
});
