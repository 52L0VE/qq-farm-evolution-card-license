var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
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
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var pcmgr_exports = {};
__export(pcmgr_exports, {
  pcmgrChannel: () => pcmgrChannel
});
module.exports = __toCommonJS(pcmgr_exports);
var import_node_crypto = __toESM(require("node:crypto"));
const nodeFs = require("node:fs");
const nodePath = require("node:path");
const { getDataFile } = require("../../../config/runtime-paths");
var import_http = require("./http");
var import_pcmgr_transport = require("./pcmgr-transport");
var import_types = require("./types");
const OAUTH_APP_ID = "wx5cd60c5d4817a188";
const HOST_APP_ID = "wx5cd60c5d4817a188";
const OAUTH_REDIRECT = "https://security.guanjia.qq.com/login";
const EXCHANGE_URL = "https://jprx.m.qq.com/data/3078/forward";
const COMMAND_FETCH_BUFFER = 20138;
const COMMAND_RENEW_KEY = 20042;
function hexGuid(value) {
  const normalized = String(value || "").trim().toLowerCase();
  if (/^[0-9a-f]{32}$/.test(normalized)) return normalized;
  return import_node_crypto.default.randomBytes(16).toString("hex");
}
async function exchangeCode(code, guid, timeoutMs) {
  const body = JSON.stringify({
    req: { platType: 3, loginAccType: 32, authCode: code, clientGuid: guid }
  });
  const response = await (0, import_http.httpRequest)(EXCHANGE_URL, null, {
    method: "POST",
    body,
    timeout: timeoutMs,
    headers: { "Content-Type": "application/json" }
  });
  if (response.status !== 200) {
    throw new import_types.ChannelExchangeError("pcmgr", "oauth_callback", `HTTP ${response.status}`);
  }
  let data;
  try {
    const rawText = response.body.toString("utf8");
    if (rawText.length > 1e6) throw new Error("oversized");
    const safeText = rawText.replace(/("accountId"\s*:\s*)(\d+)/g, '$1"$2"');
    data = JSON.parse(safeText);
  } catch {
    throw new import_types.ChannelExchangeError("pcmgr", "oauth_callback", "invalid JSON response");
  }
  const gateway = (0, import_http.numericCode)(data?.ret);
  const resp = data?.data?.resp || {};
  const business = (0, import_http.numericCode)(resp?.retCode);
  if (gateway !== 0 || business !== 0) {
    throw new import_types.ChannelExchangeError("pcmgr", "oauth_callback", "code exchange rejected", business ?? gateway);
  }
  const scopeRaw = resp?.wxscope;
  const scopes = Array.isArray(scopeRaw) ? scopeRaw.map((item) => String(item)) : String(scopeRaw || "").split(",");
  if (!scopes.some((scope) => scope.trim() === "snsapi_runtime_pcsdk")) {
    throw new import_types.ChannelExchangeError("pcmgr", "oauth_callback", "missing snsapi_runtime_pcsdk scope");
  }
  const accountId = String(resp?.accountId ?? "").trim();
  const loginKey = String(resp?.loginkey || "");
  const validAccountId = /^[1-9]\d{0,18}$/.test(accountId)
    && BigInt(accountId) <= 9223372036854775807n;
  if (!validAccountId || !loginKey || Buffer.byteLength(loginKey) > 1024) {
    throw new import_types.ChannelExchangeError("pcmgr", "oauth_callback", "invalid account identity");
  }
  const interval = (0, import_http.numericCode)(resp?.renewalTime) ?? 0;
  return {
    accountId,
    loginKey,
    clientGuid: guid,
    unionId: String(resp?.thirdPartyAccInfo?.unionId || ""),
    nickname: String(resp?.thirdPartyAccInfo?.nickName || ""),
    avatar: String(resp?.thirdPartyAccInfo?.headUrl || ""),
    renewedAt: Math.floor(Date.now() / 1e3),
    renewInterval: interval >= 0 && interval <= 365 * 86400 ? interval : 0
  };
}
function appendStringField(parts, field, value) {
  const body = Buffer.from(String(value || ""), "utf8");
  parts.push(Buffer.from([field * 8 + 2]), (0, import_pcmgr_transport.encodeVarint)(body.length), body);
}
function buildFetchBufferRequest(credential, extra = {}) {
  const parts = [
    Buffer.from([8]),
    (0, import_pcmgr_transport.encodeVarint)(BigInt(credential.accountId)),
    Buffer.from([18]),
    (0, import_pcmgr_transport.encodeVarint)(Buffer.byteLength(credential.loginKey)),
    Buffer.from(credential.loginKey),
    Buffer.from([26]),
    (0, import_pcmgr_transport.encodeVarint)(32),
    Buffer.from(credential.clientGuid)
  ];
  if (extra.includeAuthCode) appendStringField(parts, 4, extra.authCode || "");
  if (extra.includeTmpToken) appendStringField(parts, 5, extra.tmpToken || "");
  return Buffer.concat(parts);
}
function parseRenewResponse(raw, credential) {
  const fields = (0, import_pcmgr_transport.readTopLevel)(raw, "refresh_token");
  const result = fields.get(1)?.int ?? 0;
  if (result !== 0) return { code: Number(BigInt.asIntN(32, BigInt(result))) };
  const responseAccountId = fields.get(3)?.big ?? (fields.get(3)?.int !== undefined ? BigInt(fields.get(3).int) : 0n);
  if ((fields.get(2)?.int ?? 0) !== 2 || responseAccountId !== BigInt(credential.accountId)) return { code: -1 };
  const newKey = fields.get(4)?.bytes?.toString() || "";
  const interval = fields.get(5)?.int || 0;
  if (!newKey || interval < 1 || interval > 2147483647) return { code: -1 };
  return { newKey, interval };
}
function logPcmgrAttempts(attempts) {
  if (attempts.length <= 1) return;
  try {
    console.warn("[wx-login-diag] pcmgr login_buffer recovered", attempts.map(item => ({ name: item.name, ok: item.ok === true, code: item.code ?? null })));
  } catch {}
}
function writePcmgrDebug(payload) {
  try {
    const file = getDataFile("pcmgr-debug-auth.json");
    nodeFs.mkdirSync(nodePath.dirname(file), { recursive: true });
    nodeFs.writeFileSync(file, JSON.stringify(payload, null, 2) + "\n", { mode: 384 });
  } catch {}
}
function buildRenewRequest(credential) {
  return Buffer.concat([
    Buffer.from([8, 2]),
    Buffer.from([16]),
    (0, import_pcmgr_transport.encodeVarint)(BigInt(credential.accountId)),
    Buffer.from([26]),
    (0, import_pcmgr_transport.encodeVarint)(Buffer.byteLength(credential.loginKey)),
    Buffer.from(credential.loginKey),
    Buffer.from([34]),
    (0, import_pcmgr_transport.encodeVarint)(32),
    Buffer.from(credential.clientGuid)
  ]);
}
function parseBufferResponse(raw) {
  const fields = (0, import_pcmgr_transport.readTopLevel)(raw, "login_buffer");
  const code = fields.get(1)?.int || 0;
  if (code !== 0) {
    throw new import_types.ChannelExchangeError("pcmgr", "login_buffer", "credential response rejected", Number(BigInt.asIntN(32, BigInt(code))));
  }
  const buffer = fields.get(3)?.bytes?.toString() || "";
  if (!buffer) throw new import_types.ChannelExchangeError("pcmgr", "login_buffer", "response has no login buffer");
  return buffer;
}
function assertBuffer(loginBuffer) {
  const raw = Buffer.from(String(loginBuffer || ""), "base64");
  if (!raw.length || raw.toString("base64") !== loginBuffer) {
    throw new import_types.ChannelExchangeError("pcmgr", "login_buffer", "ticket provider mismatch");
  }
  let ticket;
  try { ticket = (0, import_pcmgr_transport.readTopLevel)(raw, "login_buffer"); } catch {
    throw new import_types.ChannelExchangeError("pcmgr", "login_buffer", "ticket provider mismatch");
  }
  if (!(ticket.get(1)?.bytes?.length) || !(ticket.get(2)?.bytes?.length)
    || ticket.get(3)?.bytes?.toString() !== HOST_APP_ID) {
    throw new import_types.ChannelExchangeError("pcmgr", "login_buffer", "ticket provider mismatch");
  }
}
async function fetchBuffer(credential, timeoutMs, options = {}) {
  const guid = Buffer.from(credential.clientGuid, "hex");
  const attempts = [];
  const run = async (name, extra = {}, transportOptions = {}) => {
    try {
      const raw = await (0, import_pcmgr_transport.callPcmgr)(
        COMMAND_FETCH_BUFFER,
        guid,
        buildFetchBufferRequest(credential, extra),
        timeoutMs,
        transportOptions
      );
      const buffer = parseBufferResponse(raw);
      assertBuffer(buffer);
      attempts.push({ name, ok: true });
      return buffer;
    } catch (error) {
      attempts.push({ name, ok: false, stage: error?.stage || null, code: error?.code ?? null, message: String(error?.message || error).slice(0, 120) });
      return null;
    }
  };
  let buffer = await run("base");
  if (buffer) return buffer;
  buffer = await run("legacy-head", {}, { legacyHead: true });
  if (buffer) { logPcmgrAttempts(attempts); return buffer; }
  buffer = await run("authcode", { includeAuthCode: true, authCode: options.authCode || "" });
  if (buffer) { logPcmgrAttempts(attempts); return buffer; }
  buffer = await run("authcode-legacy-head", { includeAuthCode: true, authCode: options.authCode || "" }, { legacyHead: true });
  if (buffer) { logPcmgrAttempts(attempts); return buffer; }
  buffer = await run("empty-authcode", { includeAuthCode: true, authCode: "" });
  if (buffer) { logPcmgrAttempts(attempts); return buffer; }
  buffer = await run("empty-tmp-token", { includeTmpToken: true, tmpToken: "" });
  if (buffer) { logPcmgrAttempts(attempts); return buffer; }
  // Last resort: rotate loginkey once via 20042, then retry 20138 with the new key.
  try {
    const renewRaw = await (0, import_pcmgr_transport.callPcmgr)(COMMAND_RENEW_KEY, guid, buildRenewRequest(credential), timeoutMs);
    const renewed = parseRenewResponse(renewRaw, credential);
    attempts.push({ name: "renew-20042", ok: Boolean(renewed.newKey), code: renewed.code ?? null, interval: renewed.interval ?? null });
    if (renewed.newKey) {
      credential.loginKey = renewed.newKey;
      credential.renewedAt = Math.floor(Date.now() / 1e3);
      if (renewed.interval) credential.renewInterval = renewed.interval;
      if (credential.providerData) {
        credential.providerData.loginKey = renewed.newKey;
        credential.providerData.renewedAt = credential.renewedAt;
        if (renewed.interval) credential.providerData.renewInterval = renewed.interval;
      }
      buffer = await run("renewed-base");
      if (buffer) { logPcmgrAttempts(attempts); return buffer; }
      buffer = await run("renewed-authcode", { includeAuthCode: true, authCode: options.authCode || "" });
      if (buffer) { logPcmgrAttempts(attempts); return buffer; }
    }
  } catch (error) {
    attempts.push({ name: "renew-20042", ok: false, stage: error?.stage || null, code: error?.code ?? null, message: String(error?.message || error).slice(0, 120) });
  }
  writePcmgrDebug({
    capturedAt: new Date().toISOString(),
    attempts,
  });
  const firstFailure = attempts.find(item => !item.ok);
  const code = Number.isInteger(firstFailure?.code) ? firstFailure.code : 0;
  throw new import_types.ChannelExchangeError("pcmgr", "login_buffer", "credential response rejected", code);
}
function readCredential(credential) {
  const data = credential.providerData || {};
  const accountId = String(data.accountId ?? "").trim();
  const validAccountId = /^[1-9]\d{0,18}$/.test(accountId)
    && BigInt(accountId) <= 9223372036854775807n;
  if (!validAccountId || !data.loginKey) {
    throw new import_types.ChannelExchangeError("pcmgr", "refresh_token", "missing account credential");
  }
  return {
    accountId,
    loginKey: String(data.loginKey),
    clientGuid: hexGuid(String(data.clientGuid || "")),
    unionId: String(data.unionId || ""),
    nickname: String(data.nickname || ""),
    avatar: String(data.avatar || ""),
    renewedAt: Number(data.renewedAt) || Math.floor(Date.now() / 1e3),
    renewInterval: Number(data.renewInterval) || 0
  };
}
const pcmgrChannel = {
  id: "pcmgr",
  label: "\u817E\u8BAF\u7535\u8111\u7BA1\u5BB6",
  description: "\u5FAE\u4FE1\u626B\u7801 \xB7 \u957F\u6548\u5BC6\u94A5",
  hostAppId: HOST_APP_ID,
  canRefresh: true,
  buildOAuth() {
    const state = String(Math.floor(Math.random() * 900) + 100);
    const params = new URLSearchParams({
      appid: OAUTH_APP_ID,
      redirect_uri: OAUTH_REDIRECT,
      response_type: "code",
      scope: "snsapi_login,snsapi_runtime_pcsdk",
      state,
      self_redirect: "true"
    });
    return { url: `https://open.weixin.qq.com/connect/qrconnect?${params.toString()}`, state };
  },
  async exchange(code, ctx) {
    const timeout = ctx.timeoutMs ?? 35e3;
    const guid = hexGuid();
    const credential = await exchangeCode(code, guid, timeout);
    const loginBuffer = await fetchBuffer(credential, timeout, { authCode: code });
    return {
      provider: "pcmgr",
      // 管家以 accountId 区分账号；二维码回调不一定回传 bindAccount，用渠道前缀保证唯一。
      openid: `pcmgr:${credential.accountId}`,
      unionid: credential.unionId,
      nickname: credential.nickname,
      loginBuffer,
      accessToken: credential.loginKey,
      refreshToken: credential.loginKey,
      loginType: "WX",
      expiresIn: credential.renewInterval || 59 * 86400,
      expiresAt: (credential.renewedAt + (credential.renewInterval || 59 * 86400)) * 1e3,
      observedAt: Date.now(),
      hostAppId: HOST_APP_ID,
      providerData: {
        accountId: credential.accountId,
        loginKey: credential.loginKey,
        clientGuid: credential.clientGuid,
        unionId: credential.unionId,
        nickname: credential.nickname,
        avatar: credential.avatar,
        renewedAt: credential.renewedAt,
        renewInterval: credential.renewInterval
      }
    };
  },
  async refresh(credential, ctx) {
    const timeout = ctx.timeoutMs ?? 35e3;
    const current = readCredential(credential);
    const raw = await (0, import_pcmgr_transport.callPcmgr)(COMMAND_RENEW_KEY, Buffer.from(current.clientGuid, "hex"), buildRenewRequest(current), timeout);
    const fields = (0, import_pcmgr_transport.readTopLevel)(raw, "refresh_token");
    const result = fields.get(1)?.int ?? 0;
    if (result !== 0) {
      throw new import_types.ChannelExchangeError("pcmgr", "refresh_token", "renewal rejected", Number(BigInt.asIntN(32, BigInt(result))));
    }
    const responseAccountId = fields.get(3)?.big ?? (fields.get(3)?.int !== undefined ? BigInt(fields.get(3).int) : 0n);
    if ((fields.get(2)?.int ?? 0) !== 2 || responseAccountId !== BigInt(current.accountId)) {
      throw new import_types.ChannelExchangeError("pcmgr", "refresh_token", "renewal identity mismatch");
    }
    const newKey = fields.get(4)?.bytes?.toString() || "";
    const interval = fields.get(5)?.int || 0;
    if (!newKey || interval < 1 || interval > 2147483647) {
      throw new import_types.ChannelExchangeError("pcmgr", "refresh_token", "renewal response invalid");
    }
    const rotated = {
      ...credential,
      accessToken: newKey,
      refreshToken: newKey,
      expiresIn: interval,
      expiresAt: (Math.floor(Date.now() / 1e3) + interval) * 1e3,
      observedAt: Date.now(),
      providerData: {
        ...credential.providerData || {},
        loginKey: newKey,
        renewInterval: interval,
        renewedAt: Math.floor(Date.now() / 1e3)
      }
    };
    if (ctx.onRotated) await ctx.onRotated(rotated);
    const loginBuffer = await fetchBuffer({ ...current, loginKey: newKey }, timeout);
    return { ...rotated, loginBuffer, hostAppId: HOST_APP_ID };
  }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  pcmgrChannel
});
