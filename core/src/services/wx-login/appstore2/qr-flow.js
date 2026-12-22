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
var qr_flow_exports = {};
__export(qr_flow_exports, {
  APPSTORE2_CALLBACK_URL: () => APPSTORE2_CALLBACK_URL,
  APPSTORE2_CHECK_LOGIN_URL: () => APPSTORE2_CHECK_LOGIN_URL,
  APPSTORE2_CLIENT_UA: () => APPSTORE2_CLIENT_UA,
  APPSTORE2_LOGIN_BUFFER_URL: () => APPSTORE2_LOGIN_BUFFER_URL,
  APPSTORE2_OAUTH_APP_ID: () => APPSTORE2_OAUTH_APP_ID,
  APPSTORE2_QR_CONNECT_URL: () => APPSTORE2_QR_CONNECT_URL,
  APPSTORE2_QR_IMAGE_BASE: () => APPSTORE2_QR_IMAGE_BASE,
  APPSTORE2_QR_POLL_URL: () => APPSTORE2_QR_POLL_URL,
  APPSTORE2_REFRESH_TOKEN_URL: () => APPSTORE2_REFRESH_TOKEN_URL,
  APPSTORE2_USER_INFO_URL: () => APPSTORE2_USER_INFO_URL,
  appstore2Request: () => appstore2Request,
  createAppstore2LoginStrategy: () => createAppstore2LoginStrategy,
  createAppstore2QrSession: () => createAppstore2QrSession,
  exchangeAppstore2LoginBuffer: () => exchangeAppstore2LoginBuffer,
  fetchAppstore2Nickname: () => fetchAppstore2Nickname,
  pollAppstore2Session: () => pollAppstore2Session,
  refreshAppstore2Credential: () => refreshAppstore2Credential,
  refreshAppstore2OAuthToken: () => refreshAppstore2OAuthToken,
  refreshAppstore2TokensOnly: () => refreshAppstore2TokensOnly
});
module.exports = __toCommonJS(qr_flow_exports);
var import_node_crypto = __toESM(require("node:crypto"));
var import_http = require("../channels/http");
var import_types = require("../channels/types");
var import_native_protocol = require("./native-protocol");
var import_qr_registration = require("./qr-registration");
const { credentialResponseError } = require("../credential-errors");
const APPSTORE2_OAUTH_APP_ID = "wxd44977328b36e647";
const APPSTORE2_QR_CONNECT_URL = "https://open.weixin.qq.com/connect/qrconnect";
const APPSTORE2_QR_IMAGE_BASE = "https://open.weixin.qq.com/connect/qrcode/";
const APPSTORE2_QR_POLL_URL = "https://long.open.weixin.qq.com/connect/l/qrconnect";
const APPSTORE2_CALLBACK_URL = "https://yybadaccess.3g.qq.com/pc_yyb/pcyyb_oauth";
const APPSTORE2_LOGIN_BUFFER_URL = "https://yybadaccess.3g.qq.com/pc_yyb_auth/pcyyb_get_wx_login_buffer_auth";
const APPSTORE2_USER_INFO_URL = "https://yybadaccess.3g.qq.com/pc_yyb/pcyyb_get_user_info";
const APPSTORE2_REFRESH_TOKEN_URL = "https://yybadaccess.3g.qq.com/pc_yyb_auth/pcyyb_refresh_token_auth";
const APPSTORE2_CHECK_LOGIN_URL = "https://yybadaccess.3g.qq.com/pc_yyb/pcyyb_check_login";
const APPSTORE2_CLIENT_UA = "YYBAppClient/5.10.8200.6949";
const YYB_CLIENT_UA = APPSTORE2_CLIENT_UA;
const LOGIN_BUFFER_ACCESS_KEY = "wgrdg373hy26ww2";
const DEFAULT_CREDENTIAL_EXPIRES_IN_SECONDS = 7200;
const MAX_REDIRECTS = 5;
const DEFAULT_REQUEST_TIMEOUT_MS = 35e3;
function cookieHeader(cookies) {
  return Array.from(cookies, ([name, value]) => `${name}=${value}`).join("; ");
}
function storeCookies(cookies, headers) {
  const extended = headers;
  const values = typeof extended.getSetCookie === "function" ? extended.getSetCookie() : headers.get("set-cookie") ? [headers.get("set-cookie")] : [];
  for (const raw of values) {
    const pair = String(raw || "").split(";", 1)[0].trim();
    const separator = pair.indexOf("=");
    if (separator <= 0) continue;
    const name = pair.slice(0, separator).trim();
    const value = pair.slice(separator + 1).trim().replace(/^"([^"]*)"$/, "$1");
    cookies.set(name, value);
  }
}
async function appstore2Request(url, cookies, init = {}, timeoutMs = init.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let currentUrl = url;
    let method = init.method || "GET";
    let body = init.body;
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
      const headers = new Headers(init.headers);
      if (!headers.has("User-Agent")) headers.set("User-Agent", "Mozilla/5.0");
      if (cookies.size && !headers.has("Cookie")) headers.set("Cookie", cookieHeader(cookies));
      const response = await fetch(currentUrl, {
        method,
        body,
        headers,
        redirect: "manual",
        signal: controller.signal
      });
      storeCookies(cookies, response.headers);
      const location = response.headers.get("location");
      if (init.redirect === "manual" || response.status < 300 || response.status >= 400 || !location) {
        return {
          status: response.status,
          body: Buffer.from(await response.arrayBuffer()),
          headers: response.headers,
          url: currentUrl
        };
      }
      const next = new URL(location, currentUrl);
      if (next.origin !== new URL(currentUrl).origin) {
        throw new Error("\u5FAE\u4FE1\u767B\u5F55\u8BF7\u6C42\u53D1\u751F\u8DE8\u7AD9\u8DF3\u8F6C\uFF0C\u8BF7\u91CD\u65B0\u83B7\u53D6\u4E8C\u7EF4\u7801");
      }
      currentUrl = next.toString();
      if (response.status === 303 || (response.status === 301 || response.status === 302) && method === "POST") {
        method = "GET";
        body = void 0;
      }
    }
    throw new Error("Too many redirects while contacting WeChat");
  } finally {
    clearTimeout(timer);
  }
}
function positiveSeconds(value, fallback = DEFAULT_CREDENTIAL_EXPIRES_IN_SECONDS) {
  const seconds = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : fallback;
}
function pickLoginBuffer(data) {
  const snake = data?.ext_info?.list_s?.login_buffer?.value;
  const camel = data?.extInfo?.listS?.loginBuffer?.value;
  const value = (Array.isArray(snake) ? snake[0] : void 0) || (Array.isArray(camel) ? camel[0] : void 0) || "";
  return typeof value === "string" ? value.trim() : "";
}
function ualSignedHeaders(payload, now, business = "pc_yyb_auth", accessKey = LOGIN_BUFFER_ACCESS_KEY) {
  const timestamp = String(now());
  const nonce = String(import_node_crypto.default.randomInt(1e3, 1e4));
  const signature = import_node_crypto.default.createHash("md5").update(`${payload}${timestamp}${accessKey}${nonce}`).digest("hex");
  return {
    "Content-Type": "application/json",
    "Ual-Access-Businessid": business,
    "Ual-Access-Timestamp": timestamp,
    "Ual-Access-Nonce": nonce,
    "Ual-Access-Signature": signature
  };
}
async function createAppstore2QrSession(registerQr = () => (0, import_qr_registration.registerQrSession)()) {
  const registration = await registerQr();
  try {
    const guid = registration.guid;
    const cookies = /* @__PURE__ */ new Map();
    const params = new URLSearchParams({
      appid: APPSTORE2_OAUTH_APP_ID,
      redirect_uri: `${APPSTORE2_CALLBACK_URL}?login_type=WX`,
      response_type: "code",
      scope: "snsapi_login,snsapi_runtime_pcsdk",
      state: guid,
      fast_login: "1",
      self_redirect: "true"
    });
    const page = await appstore2Request(`${APPSTORE2_QR_CONNECT_URL}?${params}`, cookies);
    if (page.status < 200 || page.status >= 300) {
      throw new Error(`Unable to create WeChat QR session (HTTP ${page.status})`);
    }
    const uuid = /\/connect\/qrcode\/([^"'>\s]+)/.exec(page.body.toString("utf8"))?.[1];
    if (!uuid) throw new Error("Unable to parse the WeChat QR session");
    const qr = await appstore2Request(
      `${APPSTORE2_QR_IMAGE_BASE}${encodeURIComponent(uuid)}`,
      cookies
    );
    if (qr.status < 200 || qr.status >= 300) {
      throw new Error(`Unable to download WeChat QR image (HTTP ${qr.status})`);
    }
    const session = {
      channel: "appstore2",
      state: guid,
      jar: new import_http.CookieJar(),
      cookies,
      uuid,
      guid,
      registration
    };
    (0, import_qr_registration.assertRegistration)(session);
    return { session, qr: qr.body };
  } catch (error) {
    registration.release();
    throw error;
  }
}
async function pollAppstore2Session(session) {
  if (session.oauthCode || session.oauthCallbackComplete) return "authorized";
  (0, import_qr_registration.assertRegistration)(session);
  const params = new URLSearchParams({
    uuid: String(session.uuid || ""),
    _: String(Date.now())
  });
  const response = await appstore2Request(
    `${APPSTORE2_QR_POLL_URL}?${params}`,
    session.cookies || /* @__PURE__ */ new Map()
  );
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`WeChat QR polling failed (HTTP ${response.status})`);
  }
  const body = response.body.toString("utf8");
  const errcode = /wx_errcode\s*=\s*(\d+)/.exec(body)?.[1];
  if (errcode === "408") return "waiting";
  if (errcode === "404") return "scanned";
  if (errcode === "403") return "cancelled";
  if (errcode === "402") return "expired";
  if (errcode === "405") {
    const code = /wx_code\s*=\s*["']([^"']+)["']/.exec(body)?.[1];
    if (!code) throw new Error("WeChat authorization response did not include a code");
    session.oauthCode = code;
    return "authorized";
  }
  throw new Error("Unrecognized WeChat QR polling response");
}
async function exchangeAppstore2LoginBuffer(session, options = {}) {
  const now = options.now || Date.now;
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  if (session.loginBuffer && session.openid) {
    return { openid: session.openid, loginBuffer: session.loginBuffer };
  }
  if (!session.oauthCallbackComplete) {
    if (session.oauthCallbackAttempted || !/^[a-f0-9]{32}$/.test(session.guid || "")) {
      throw Object.assign(new Error("\u626B\u7801\u6388\u6743\u4F1A\u8BDD\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u83B7\u53D6\u4E8C\u7EF4\u7801"), {
        wxStage: "oauth_callback"
      });
    }
    if (!session.oauthCode) throw new Error("Waiting for scan authorization");
    (0, import_qr_registration.assertRegistration)(session);
    session.oauthCallbackAttempted = true;
    const guid = session.guid;
    const params = new URLSearchParams({
      login_type: "WX",
      code: session.oauthCode,
      state: guid
    });
    session.oauthCode = void 0;
    const callbackCookies = /* @__PURE__ */ new Map([["guid", guid]]);
    let callback;
    try {
      callback = await appstore2Request(
        `${APPSTORE2_CALLBACK_URL}?${params}`,
        callbackCookies,
        {
          redirect: "manual",
          headers: {
            "User-Agent": YYB_CLIENT_UA,
            "Referer": `${new URL(APPSTORE2_QR_CONNECT_URL).origin}/`,
            "Ual-Access-Guid": guid
          }
        },
        timeoutMs
      );
    } catch {
      throw Object.assign(new Error("\u5FAE\u4FE1\u6388\u6743\u5151\u6362\u7F51\u7EDC\u5F02\u5E38\uFF0C\u8BF7\u91CD\u65B0\u83B7\u53D6\u4E8C\u7EF4\u7801"), {
        wxStage: "oauth_callback"
      });
    } finally {
      session.registration?.release();
    }
    const openid2 = callbackCookies.get("openid");
    const accessToken2 = callbackCookies.get("accesstoken");
    if (callback.status < 200 || callback.status >= 400 || !openid2 || !accessToken2) {
      let upstreamCode;
      try {
        const parsed = JSON.parse(callback.body.toString("utf8"));
        const code = parsed?.code;
        if (Number.isInteger(code) && Math.abs(code) <= 999999) upstreamCode = code;
      } catch {
      }
      throw Object.assign(
        new Error(callback.status >= 400 ? `\u5FAE\u4FE1\u6388\u6743\u5151\u6362\u5931\u8D25\uFF08HTTP ${callback.status}\uFF09\uFF0C\u8BF7\u91CD\u65B0\u83B7\u53D6\u4E8C\u7EF4\u7801\u5E76\u5728\u5FAE\u4FE1\u5185\u786E\u8BA4` : "\u5FAE\u4FE1\u6388\u6743\u5151\u6362\u672A\u8FD4\u56DE\u51ED\u636E\uFF0C\u8BF7\u91CD\u65B0\u83B7\u53D6\u4E8C\u7EF4\u7801\u5E76\u5728\u5FAE\u4FE1\u5185\u786E\u8BA4"),
        {
          wxStage: "oauth_callback",
          wxCode: callback.status,
          upstreamCode
        }
      );
    }
    session.cookies = callbackCookies;
    session.openid = openid2;
    session.accessToken = accessToken2;
    session.refreshToken = callbackCookies.get("refreshtoken") || "";
    session.loginType = callbackCookies.get("logintype") || "WX";
    session.expiresIn = positiveSeconds(callbackCookies.get("expires_in"));
    session.expiresAt = now() + session.expiresIn * 1e3;
    session.observedAt = now();
    session.oauthCallbackComplete = true;
  }
  const openid = String(session.openid || "");
  const accessToken = String(session.accessToken || "");
  if (!openid || !accessToken) {
    throw Object.assign(new Error("\u5FAE\u4FE1\u6388\u6743\u5151\u6362\u672A\u8FD4\u56DE\u51ED\u636E\uFF0C\u8BF7\u91CD\u65B0\u83B7\u53D6\u4E8C\u7EF4\u7801\u5E76\u5728\u5FAE\u4FE1\u5185\u786E\u8BA4"), {
      wxStage: "oauth_callback"
    });
  }
  const refreshToken = session.refreshToken || "";
  const loginType = session.loginType || "WX";
  const expiresIn = positiveSeconds(session.expiresIn);
  const expiresAt = Number(session.expiresAt) || now() + expiresIn * 1e3;
  const payload = JSON.stringify({
    extInfo: {
      listS: {
        unionid: { value: [openid] },
        user_id: { value: [openid] },
        access_token: { value: [accessToken] }
      },
      listI: { user_type: { value: [0] } }
    }
  });
  const response = await appstore2Request(
    APPSTORE2_LOGIN_BUFFER_URL,
    session.cookies || /* @__PURE__ */ new Map(),
    {
      method: "POST",
      body: payload,
      headers: ualSignedHeaders(payload, now)
    },
    timeoutMs
  );
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Unable to obtain WeChat login buffer (HTTP ${response.status})`);
  }
  let data;
  try {
    data = JSON.parse(response.body.toString("utf8"));
  } catch {
    throw new Error("Unable to parse WeChat login buffer response");
  }
  const loginBuffer = (0, import_http.numericCode)(data?.code) === 0 ? pickLoginBuffer(data) : "";
  if (!loginBuffer) throw credentialResponseError("login_buffer", data);
  session.cookies?.clear();
  session.openid = openid;
  session.accessToken = accessToken;
  session.refreshToken = refreshToken;
  session.loginType = loginType;
  session.expiresIn = expiresIn;
  session.expiresAt = expiresAt;
  session.observedAt = now();
  session.loginBuffer = loginBuffer;
  session.hostAppId = (0, import_types.loginBufferHostAppId)(loginBuffer);
  return { openid, loginBuffer };
}
async function fetchAppstore2Nickname(session, timeoutMs = 4e3, now = Date.now) {
  const openid = String(session.openid || "");
  const accessToken = String(session.accessToken || "");
  if (!openid || !accessToken) return "";
  const timestamp = String(now());
  const nonce = String(import_node_crypto.default.randomInt(1e3, 1e4));
  const requestId = String(import_node_crypto.default.randomInt(1e3, 1e4));
  const signature = import_node_crypto.default.createHash("md5").update(`${timestamp}${nonce}`).digest("hex");
  try {
    const response = await appstore2Request(
      APPSTORE2_USER_INFO_URL,
      /* @__PURE__ */ new Map(),
      {
        headers: {
          "Ual-Access-Access-Token": accessToken,
          "Ual-Access-Login-Type": "2",
          "Ual-Access-Openid": openid,
          "Ual-Access-Businessid": "pc_yyb",
          "Ual-Access-Guid": session.guid || "web",
          "Ual-Access-Nonce": nonce,
          "Ual-Access-Requestid": requestId,
          "Ual-Access-Signature": signature,
          "Ual-Access-Timestamp": timestamp
        }
      },
      timeoutMs
    );
    if (response.status < 200 || response.status >= 300) return "";
    const data = JSON.parse(response.body.toString("utf8"));
    for (const key of ["nick_name", "nickname", "nickName"]) {
      const value = data?.[key];
      if (typeof value === "string" && value.trim()) return value.trim().slice(0, 64);
    }
  } catch {
  }
  return "";
}
function createAppstore2LoginStrategy(overrides = {}) {
  const dependencies = {
    registerQr: () => (0, import_qr_registration.registerQrSession)(),
    now: () => Date.now(),
    ...overrides
  };
  return {
    createQrSession: () => createAppstore2QrSession(dependencies.registerQr),
    poll: (session) => pollAppstore2Session(session),
    async confirm(session) {
      const exchanged = await exchangeAppstore2LoginBuffer(session, { now: dependencies.now });
      const nickname = await fetchAppstore2Nickname(session, 4e3, dependencies.now);
      const expiresIn = positiveSeconds(session.expiresIn);
      const expiresAt = Number(session.expiresAt) || dependencies.now() + expiresIn * 1e3;
      return {
        provider: "appstore2",
        openid: exchanged.openid,
        unionid: session.unionid || "",
        nickname,
        loginBuffer: exchanged.loginBuffer,
        accessToken: session.accessToken || "",
        refreshToken: session.refreshToken || "",
        loginType: session.loginType || "WX",
        expiresAt,
        expiresIn,
        observedAt: Number(session.observedAt) || dependencies.now(),
        hostAppId: (0, import_types.loginBufferHostAppId)(exchanged.loginBuffer) || session.hostAppId || "",
        providerData: { guid: session.guid || "" }
      };
    },
    async issueCode(sessionOrCredential, appId, options = {}) {
      const loginBuffer = String(sessionOrCredential?.loginBuffer || "");
      if (!loginBuffer) throw new Error("WeChat login session has not been confirmed");
      const accountId = String(options.accountId || "");
      return (0, import_native_protocol.getNativeWxLoginCode)(loginBuffer, appId, accountId ? { accountId } : {});
    }
  };
}
const TOKEN_REFRESH_ENDPOINTS = [
  {
    url: APPSTORE2_REFRESH_TOKEN_URL,
    business: "pc_yyb_auth",
    accessKey: LOGIN_BUFFER_ACCESS_KEY
  },
  {
    url: APPSTORE2_CHECK_LOGIN_URL,
    business: "pc_yyb",
    accessKey: ""
  }
];
function asRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function parseTokenInfo(data) {
  const nested = asRecord(data?.data);
  return asRecord(data?.user_info || data?.userInfo || nested.user_info || nested.userInfo);
}
async function requestAppstore2TokenRefresh(input, options) {
  const payload = JSON.stringify({
    userInfo: {
      openId: input.openid,
      refreshToken: input.refreshToken,
      accessToken: input.accessToken || "",
      loginType: "WX"
    }
  });
  let last = { status: 0, data: {} };
  for (const endpoint of TOKEN_REFRESH_ENDPOINTS) {
    const response = await appstore2Request(
      endpoint.url,
      /* @__PURE__ */ new Map(),
      {
        method: "POST",
        body: payload,
        headers: {
          ...ualSignedHeaders(payload, options.now, endpoint.business, endpoint.accessKey),
          // 显式带当前凭据，不依赖之前扫码进程内存里的 Cookie。
          "Cookie": `openid=${input.openid}; accesstoken=${input.accessToken || ""}; refreshtoken=${input.refreshToken}`
        }
      },
      options.timeoutMs
    );
    if (response.status < 200 || response.status >= 300) {
      throw Object.assign(
        new Error(`Unable to refresh WeChat token (HTTP ${response.status})`),
        { wxStage: "refresh_token", wxCode: response.status }
      );
    }
    let data;
    try {
      data = asRecord(JSON.parse(response.body.toString("utf8")));
    } catch {
      throw Object.assign(new Error("Unable to parse WeChat token refresh response"), {
        wxStage: "refresh_token"
      });
    }
    last = { status: response.status, data };
    if ((0, import_http.numericCode)(data.code) !== -109) return last;
  }
  return last;
}
async function refreshAppstore2OAuthToken(input, options = {}) {
  const now = options.now || Date.now;
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const openid = String(input?.openid || "").trim();
  const refreshtoken = String(input?.refreshToken || "").trim();
  const accesstoken = String(input?.accessToken || "").trim();
  if (!openid || !refreshtoken) {
    throw Object.assign(new Error("\u7F3A\u5C11\u5237\u65B0\u51ED\u8BC1\uFF08refresh token\uFF09\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801\u767B\u5F55"), {
      wxStage: "refresh_token"
    });
  }
  const { data } = await requestAppstore2TokenRefresh(
    { openid, refreshToken: refreshtoken, accessToken: accesstoken },
    { now, timeoutMs }
  );
  if ((0, import_http.numericCode)(data.code) !== 0) throw credentialResponseError("refresh_token", data);
  const info = parseTokenInfo(data);
  const nextAccessToken = String(
    info.access_token || info.accessToken || info.accesstoken || ""
  );
  if (!nextAccessToken) {
    throw Object.assign(new Error("\u5FAE\u4FE1\u6388\u6743\u7EED\u671F\u54CD\u5E94\u7F3A\u5C11 access_token"), {
      wxStage: "refresh_token"
    });
  }
  const nextRefreshToken = String(
    info.refresh_token || info.refreshToken || info.refreshtoken || refreshtoken
  );
  const expiresIn = positiveSeconds(
    info.expires_in ?? info.expiresIn ?? data.expires_in ?? data.expiresIn
  );
  const refreshedAt = now();
  return {
    openid,
    accessToken: nextAccessToken,
    refreshToken: nextRefreshToken,
    expiresIn,
    expiresAt: refreshedAt + expiresIn * 1e3,
    refreshedAt,
    refreshTokenRotated: nextRefreshToken !== refreshtoken
  };
}
async function requestAppstore2LoginBufferForRefresh(input, options) {
  const payload = JSON.stringify({
    extInfo: {
      listS: {
        unionid: { value: [input.openid] },
        user_id: { value: [input.openid] },
        access_token: { value: [input.accessToken] }
      },
      listI: { user_type: { value: [0] } }
    }
  });
  const response = await appstore2Request(
    APPSTORE2_LOGIN_BUFFER_URL,
    /* @__PURE__ */ new Map(),
    {
      method: "POST",
      body: payload,
      headers: {
        ...ualSignedHeaders(payload, options.now),
        "Cookie": `openid=${input.openid}; accesstoken=${input.accessToken}; refreshtoken=${input.refreshToken}`
      }
    },
    options.timeoutMs
  );
  if (response.status < 200 || response.status >= 300) {
    throw Object.assign(
      new Error(`Unable to obtain WeChat login buffer (HTTP ${response.status})`),
      { wxStage: "login_buffer", wxCode: response.status }
    );
  }
  let data;
  try {
    data = JSON.parse(response.body.toString("utf8"));
  } catch {
    throw Object.assign(new Error("Unable to parse WeChat login buffer response"), {
      wxStage: "login_buffer"
    });
  }
  const loginBuffer = (0, import_http.numericCode)(data?.code) === 0 ? pickLoginBuffer(data) : "";
  if (!loginBuffer) throw credentialResponseError("login_buffer", data);
  return loginBuffer;
}
async function refreshAppstore2TokensOnly(credential, options = {}) {
  const tokens = await refreshAppstore2OAuthToken(
    {
      openid: credential.openid,
      refreshToken: credential.refreshToken,
      accessToken: credential.accessToken
    },
    options
  );
  return {
    ...credential,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresIn: tokens.expiresIn,
    expiresAt: tokens.expiresAt,
    observedAt: tokens.refreshedAt
  };
}
async function refreshAppstore2Credential(credential, ctx) {
  const now = ctx.now || Date.now;
  const timeoutMs = ctx.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const rotated = await refreshAppstore2TokensOnly(credential, { now, timeoutMs });
  if (typeof ctx.onRotated === "function") await ctx.onRotated(rotated);
  if (typeof ctx.shouldContinue === "function" && !ctx.shouldContinue()) {
    throw Object.assign(new Error("\u5FAE\u4FE1\u51ED\u8BC1\u5237\u65B0\u5DF2\u53D6\u6D88"), { wxStage: "refresh_token" });
  }
  let loginBuffer;
  try {
    loginBuffer = await requestAppstore2LoginBufferForRefresh(
      {
        openid: rotated.openid,
        accessToken: rotated.accessToken,
        refreshToken: rotated.refreshToken
      },
      { now, timeoutMs }
    );
  } catch (error) {
    const wrapped = error instanceof Error ? error : new Error(String(error));
    if (wrapped.wxStage === void 0) wrapped.wxStage = "login_buffer";
    wrapped.rotated = {
      openid: rotated.openid,
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
      expiresIn: rotated.expiresIn,
      expiresAt: rotated.expiresAt,
      refreshedAt: rotated.observedAt
    };
    throw wrapped;
  }
  return {
    ...rotated,
    loginBuffer,
    hostAppId: (0, import_types.loginBufferHostAppId)(loginBuffer) || credential.hostAppId || ""
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  APPSTORE2_CALLBACK_URL,
  APPSTORE2_CHECK_LOGIN_URL,
  APPSTORE2_CLIENT_UA,
  APPSTORE2_LOGIN_BUFFER_URL,
  APPSTORE2_OAUTH_APP_ID,
  APPSTORE2_QR_CONNECT_URL,
  APPSTORE2_QR_IMAGE_BASE,
  APPSTORE2_QR_POLL_URL,
  APPSTORE2_REFRESH_TOKEN_URL,
  APPSTORE2_USER_INFO_URL,
  appstore2Request,
  createAppstore2LoginStrategy,
  createAppstore2QrSession,
  exchangeAppstore2LoginBuffer,
  fetchAppstore2Nickname,
  pollAppstore2Session,
  refreshAppstore2Credential,
  refreshAppstore2OAuthToken,
  refreshAppstore2TokensOnly
});
