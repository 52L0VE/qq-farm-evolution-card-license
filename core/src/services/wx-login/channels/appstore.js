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
var appstore_exports = {};
__export(appstore_exports, {
  APPSTORE_APP_ID: () => APPSTORE_APP_ID,
  WEIXIN_REFERER: () => WEIXIN_REFERER,
  YYB_CLIENT_UA: () => YYB_CLIENT_UA,
  YYB_QR_REFERER: () => YYB_QR_REFERER,
  appstoreChannel: () => appstoreChannel,
  buildOAuthUrl: () => buildOAuthUrl,
  fetchNickname: () => fetchNickname,
  guidRegistrar: () => guidRegistrar,
  newAppStoreGuid: () => newAppStoreGuid,
  registerAppStoreGuid: () => registerAppStoreGuid,
  requestLoginBuffer: () => requestLoginBuffer
});
module.exports = __toCommonJS(appstore_exports);
var import_node_crypto = __toESM(require("node:crypto"));
var import_http = require("./http");
var import_credentials = require("./credentials");
var import_types = require("./types");
var import_ws = require("./ws");
var import_callback_probe = require("./callback-probe");
var import_device_identity = require("./device-identity");
const APPSTORE_APP_ID = "wxd44977328b36e647";
const YYB_HOST = "https://yybadaccess.3g.qq.com";
const CALLBACK_URL = `${YYB_HOST}/pc_yyb/pcyyb_oauth`;
const LOGIN_BUFFER_URL = `${YYB_HOST}/pc_yyb_auth/pcyyb_get_wx_login_buffer_auth`;
const USER_INFO_URL = `${YYB_HOST}/pc_yyb/pcyyb_get_user_info`;
const SUBSCRIBE_URL = "wss://yybadaccessuse.3g.qq.com/pcyyb/subscribe";
const YYB_CLIENT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0 CefView/1.0 (Windows; en-us) YYBAppClient/5.10.8100.6910 Safari/537.36";
const YYB_QR_REFERER = "https://pc.yyb.qq.com/";
const WEIXIN_REFERER = "https://open.weixin.qq.com/";
const QR_EMBED_HREF = "data:text/css;base64," + Buffer.from(
  "\n.impowerBox .qrcode {width: 160px;margin-top:25px}\n.impowerBox .title {display: none;}\n.impowerBox .info {width: 206px;}\n.status_icon {display: none}\n.impowerBox .status {text-align: center;}\n.js_quick_login {margin-top: 20px}\n"
).toString("base64");
const LOGIN_BUFFER_ACCESS_KEY = "wgrdg373hy26ww2";
const DEFAULT_EXPIRES_IN_SECONDS = 7200;
const GUID_REGISTER_TIMEOUT_MS = 12e3;
function newAppStoreGuid() {
  return import_node_crypto.default.randomBytes(16).toString("hex");
}
async function registerAppStoreGuid(guid, timeoutMs = GUID_REGISTER_TIMEOUT_MS) {
  const payload = JSON.stringify({ guid, type: 2 });
  try {
    await (0, import_ws.wsPing)(SUBSCRIBE_URL, payload, timeoutMs);
  } catch (error) {
    const reason = /timed out|timeout/i.test(String(error?.message || error)) ? "WeChat client GUID registration did not receive pong" : `WeChat client GUID registration failed: ${String(error?.message || error).slice(0, 120)}`;
    throw new import_types.ChannelExchangeError("appstore", "guid_register", reason);
  }
}
const guidRegistrar = {
  current: (guid, timeoutMs) => registerAppStoreGuid(guid, timeoutMs)
};
function buildOAuthUrl(appId, redirectUri, state, extra = {}) {
  const params = new URLSearchParams({
    appid: appId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "snsapi_login,snsapi_runtime_pcsdk",
    state,
    ...extra
  });
  return { url: `https://open.weixin.qq.com/connect/qrconnect?${params.toString()}`, state };
}
function accessSignature(payload, timestamp, nonce) {
  return import_node_crypto.default.createHash("md5").update(`${payload}${timestamp}${LOGIN_BUFFER_ACCESS_KEY}${nonce}`).digest("hex");
}
function cookieHeaderValue(value) {
  return String(value || "").replace(/[\r\n;]/g, "");
}
async function requestLoginBuffer(identity, timeoutMs) {
  const payload = JSON.stringify({
    extInfo: {
      listS: {
        unionid: { value: [identity.openid] },
        user_id: { value: [identity.openid] },
        access_token: { value: [identity.accessToken] }
      },
      listI: { user_type: { value: [0] } }
    }
  });
  const timestamp = String(Date.now());
  const nonce = String(import_node_crypto.default.randomInt(1e3, 1e4));
  const response = await (0, import_http.httpRequest)(LOGIN_BUFFER_URL, null, {
    method: "POST",
    body: payload,
    timeout: timeoutMs,
    headers: {
      "Content-Type": "application/json",
      "Ual-Access-Businessid": "pc_yyb_auth",
      "Ual-Access-Timestamp": timestamp,
      "Ual-Access-Nonce": nonce,
      "Ual-Access-Signature": accessSignature(payload, timestamp, nonce),
      "Cookie": `openid=${cookieHeaderValue(identity.openid)}; accesstoken=${cookieHeaderValue(identity.accessToken)}; refreshtoken=${cookieHeaderValue(identity.refreshToken || "")}`
    }
  });
  if (response.status < 200 || response.status >= 300) {
    throw new import_types.ChannelExchangeError("appstore", "login_buffer", `HTTP ${response.status}`);
  }
  let data;
  try {
    data = (0, import_http.parseJson)(response.body);
  } catch {
    throw new import_types.ChannelExchangeError("appstore", "login_buffer", "invalid JSON response");
  }
  const code = (0, import_http.numericCode)(data?.code);
  if (code !== 0) {
    throw new import_types.ChannelExchangeError("appstore", "login_buffer", "credential response rejected", code);
  }
  const source = data || {};
  const snake = source?.ext_info?.list_s?.login_buffer?.value;
  const camel = source?.extInfo?.listS?.loginBuffer?.value;
  const value = (Array.isArray(snake) ? snake[0] : void 0) || (Array.isArray(camel) ? camel[0] : void 0) || "";
  const loginBuffer = typeof value === "string" ? value.trim() : "";
  if (!loginBuffer) throw new import_types.ChannelExchangeError("appstore", "login_buffer", "missing login buffer");
  const hostAppId = (0, import_types.loginBufferHostAppId)(loginBuffer);
  if (!hostAppId) throw new import_types.ChannelExchangeError("appstore", "login_buffer", "unreadable login buffer");
  return { loginBuffer, hostAppId };
}
async function fetchNickname(openid, accessToken, guid, timeoutMs) {
  const timestamp = String(Date.now());
  const nonce = String(import_node_crypto.default.randomInt(0, 1e4));
  const requestId = String(import_node_crypto.default.randomInt(1e3, 1e4));
  const signature = import_node_crypto.default.createHash("md5").update(`${timestamp}${nonce}`).digest("hex");
  try {
    const response = await (0, import_http.httpRequest)(USER_INFO_URL, null, {
      timeout: timeoutMs,
      headers: {
        "Ual-Access-Access-Token": accessToken,
        "Ual-Access-Login-Type": "2",
        "Ual-Access-Openid": openid,
        "Ual-Access-Businessid": "pc_yyb",
        "Ual-Access-Guid": guid || "web",
        "Ual-Access-Nonce": nonce,
        "Ual-Access-Requestid": requestId,
        "Ual-Access-Signature": signature,
        "Ual-Access-Timestamp": timestamp
      }
    });
    if (response.status < 200 || response.status >= 300) return "";
    const data = (0, import_http.parseJson)(response.body);
    for (const key of ["nick_name", "nickname", "nickName"]) {
      const value = data?.[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  } catch {
  }
  return "";
}
function positiveSeconds(value, fallback = DEFAULT_EXPIRES_IN_SECONDS) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
const appstoreChannel = {
  id: "appstore",
  label: "\u5E94\u7528\u5B9D",
  description: "\u5FAE\u4FE1\u626B\u7801 \xB7 \u9700\u5C0F\u6E38\u620F\u6743\u9650",
  hostAppId: APPSTORE_APP_ID,
  canRefresh: true,
  async buildOAuth() {
    const guid = (0, import_device_identity.getDeviceGuid)();
    const params = new URLSearchParams({
      appid: APPSTORE_APP_ID,
      fast_login: "1",
      href: QR_EMBED_HREF,
      redirect_uri: `${CALLBACK_URL}?login_type=WX`,
      response_type: "code",
      scope: "snsapi_login,snsapi_runtime_pcsdk",
      self_redirect: "true",
      state: guid
    });
    return {
      url: `https://open.weixin.qq.com/connect/qrconnect?${params.toString()}`,
      state: guid,
      headers: {
        "User-Agent": YYB_CLIENT_UA,
        "Referer": YYB_QR_REFERER,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7"
      },
      cookies: (0, import_device_identity.getAppstoreDeviceCookies)()
    };
  },
  async exchange(code, ctx) {
    const timeout = ctx.timeoutMs ?? 35e3;
    const guid = ctx.state;
    const host = new URL(YYB_HOST).hostname;
    const params = new URLSearchParams({ login_type: "WX", code, state: guid });
    const callbackUrl = `${CALLBACK_URL}?${params.toString()}`;
    const officialHeaders = {
      "sec-ch-ua": '"Not(A:Brand";v="8", "Chromium";v="144"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-platform": '"Windows"',
      "upgrade-insecure-requests": "1",
      "User-Agent": YYB_CLIENT_UA,
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
      "Referer": WEIXIN_REFERER,
      "Accept-Language": "en-US,en;q=0.9",
      "Sec-Fetch-Site": "same-site",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Dest": "iframe",
      "Priority": "u=0, i"
    };
    const paramsNoState = new URLSearchParams({ login_type: "WX", code });
    const outcome = await (0, import_callback_probe.probeCallback)(
      "appstore",
      callbackUrl,
      timeout,
      [
        { name: "app-official", headers: officialHeaders, followRedirects: false },
        { name: "web-minimal", headers: { "User-Agent": "Mozilla/5.0" }, followRedirects: true },
        {
          name: "web-referer",
          headers: { "User-Agent": "Mozilla/5.0", "Referer": WEIXIN_REFERER },
          followRedirects: true
        },
        { name: "app-official-follow", headers: officialHeaders, followRedirects: true },
        {
          name: "web-no-state",
          url: `${CALLBACK_URL}?${paramsNoState.toString()}`,
          headers: { "User-Agent": "Mozilla/5.0" },
          followRedirects: true
        }
      ],
      (_res, jar) => {
        const openid2 = jar.get(host, "openid") || "";
        const accessToken2 = jar.get(host, "accesstoken") || "";
        if (!openid2 || !accessToken2) return null;
        return {
          openid: openid2,
          accessToken: accessToken2,
          refreshToken: jar.get(host, "refreshtoken") || "",
          loginType: jar.get(host, "logintype") || "WX",
          expiresIn: positiveSeconds(jar.get(host, "expires_in"))
        };
      },
      ctx.jar
    );
    if (!outcome.ok || !outcome.value) {
      throw new import_types.ChannelExchangeError("appstore", "oauth_callback", `HTTP ${outcome.status}`);
    }
    const { openid, accessToken, refreshToken, loginType, expiresIn } = outcome.value;
    const { loginBuffer, hostAppId } = await requestLoginBuffer({ openid, accessToken, refreshToken }, timeout);
    const nickname = await fetchNickname(openid, accessToken, guid, timeout);
    return {
      provider: "appstore",
      openid,
      unionid: "",
      nickname,
      loginBuffer,
      accessToken,
      refreshToken,
      loginType,
      expiresAt: Date.now() + expiresIn * 1e3,
      expiresIn,
      observedAt: Date.now(),
      hostAppId,
      providerData: { guid }
    };
  },
  async refresh(credential, ctx) {
    if (!credential.refreshToken) {
      throw new import_types.ChannelExchangeError("appstore", "refresh_token", "empty token");
    }
    const timeout = ctx.timeoutMs ?? 35e3;
    const previous = {
      openid: credential.openid,
      accessToken: credential.accessToken,
      refreshToken: credential.refreshToken,
      loginType: credential.loginType
    };
    let tokens = await (0, import_credentials.requestTokenRefresh)(previous, import_credentials.YYB_REFRESH_TOKEN_URL, "pc_yyb_auth", import_credentials.AUTH_ACCESS_KEY, timeout);
    if (tokens.code === -109) {
      tokens = await (0, import_credentials.requestTokenRefresh)(previous, import_credentials.YYB_CHECK_LOGIN_URL, "pc_yyb", "", timeout);
    }
    if (tokens.code === -109) {
      tokens = await (0, import_credentials.requestTokenRefresh)(previous, import_credentials.SYZS_CHECK_LOGIN_URL, "syzslogin", "", timeout);
    }
    if (tokens.code !== 0) {
      throw new import_types.ChannelExchangeError("appstore", "refresh_token", "credential response rejected", tokens.code);
    }
    const accessToken = tokens.accessToken || credential.accessToken;
    const refreshToken = tokens.refreshToken || credential.refreshToken;
    if (!accessToken) throw new import_types.ChannelExchangeError("appstore", "refresh_token", "response missing access_token");
    const rotated = {
      ...credential,
      accessToken,
      refreshToken,
      expiresIn: tokens.expiresIn,
      expiresAt: Date.now() + tokens.expiresIn * 1e3,
      observedAt: Date.now()
    };
    if (ctx.onRotated) await ctx.onRotated(rotated);
    const { loginBuffer, hostAppId } = await requestLoginBuffer({ openid: rotated.openid, accessToken, refreshToken }, timeout);
    return { ...rotated, loginBuffer, hostAppId };
  }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  APPSTORE_APP_ID,
  WEIXIN_REFERER,
  YYB_CLIENT_UA,
  YYB_QR_REFERER,
  appstoreChannel,
  buildOAuthUrl,
  fetchNickname,
  guidRegistrar,
  newAppStoreGuid,
  registerAppStoreGuid,
  requestLoginBuffer
});
