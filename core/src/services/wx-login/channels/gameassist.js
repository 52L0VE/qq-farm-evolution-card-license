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
var gameassist_exports = {};
__export(gameassist_exports, {
  SYZS_CLIENT_UA: () => SYZS_CLIENT_UA,
  gameassistChannel: () => gameassistChannel
});
module.exports = __toCommonJS(gameassist_exports);
var import_appstore = require("./appstore");
const WebSocket = require("ws");
var import_credentials = require("./credentials");
var import_types = require("./types");
var import_callback_probe = require("./callback-probe");
var import_device_identity = require("./device-identity");
const OAUTH_APP_ID = "wxef99873dbfab493c";
const HOST_APP_ID = "wxd44977328b36e647";
const CALLBACK_URL = "https://yybadaccess.3g.qq.com/syzslogin/syzs_oauth";
const SCOPE = "snsapi_login,snsapi_runtime_pcsdk";
const DEFAULT_EXPIRES_IN_SECONDS = 30 * 86400;
const SYZS_CLIENT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0 CefView/1.0 (Windows; en-us) SYZSAppClient/6.10.7110.578 Safari/537.36";
const SYZS_QR_REFERER = "https://pc.syzs.qq.com/";
const SYZS_AUTH_REFERER = "https://open.weixin.qq.com/";
const BROWSER_ACCEPT = "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7";
function pick(source, ...keys) {
  if (!source || typeof source !== "object") return "";
  for (const key of keys) {
    const value = source[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}
function pickNumber(source, ...keys) {
  if (!source || typeof source !== "object") return 0;
  for (const key of keys) {
    const parsed = Number(source[key]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}
function toRelativeSeconds(value, now) {
  if (!value) return 0;
  if (value > 1e12) return Math.max(1, Math.round((value - now) / 1e3));
  if (value > 1e9) return Math.max(1, Math.round(value - now / 1e3));
  return Math.round(value);
}
function parseCookieText(raw) {
  const out = /* @__PURE__ */ new Map();
  for (const piece of String(raw || "").split(";")) {
    const index = piece.indexOf("=");
    if (index <= 0) continue;
    out.set(piece.slice(0, index).trim().toLowerCase(), piece.slice(index + 1).trim());
  }
  return out;
}
function cookiesFromHtml(html) {
  const out = /* @__PURE__ */ new Map();
  const pattern = /document\.cookie\s*=\s*["']([^"']+)["']/g;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    for (const [name, value] of parseCookieText(match[1])) out.set(name, value);
  }
  return out;
}
function buildCallbackCredential(source, json, now) {
  const merged = {};
  for (const [key, value] of source) merged[key] = value;
  const read = (...keys) => pick(json, ...keys) || pick(merged, ...keys) || "";
  const expiresRaw = pickNumber(json, "expireTime", "expires_in", "expiresIn") || Number(pick(merged, "expiretime", "expires_in") || 0);
  const expiresIn = toRelativeSeconds(expiresRaw, now) || DEFAULT_EXPIRES_IN_SECONDS;
  return {
    openid: read("openId", "openid"),
    accessToken: read("accessToken", "access_token", "accesstoken"),
    refreshToken: read("refreshToken", "refresh_token", "refreshtoken"),
    loginType: read("loginType", "login_type", "logintype") || "WX",
    scope: read("scope"),
    expiresIn,
    expiresAt: now + expiresIn * 1e3,
    nickname: read("nickName", "nickname", "nick_name")
  };
}
function assertScope(scope) {
  if (scope && !scope.includes("snsapi_runtime_pcsdk")) {
    throw new import_types.ChannelExchangeError("gameassist", "oauth_callback", "missing snsapi_runtime_pcsdk scope");
  }
}
const SYZS_SUBSCRIBE_URL = "wss://yybadaccessuse.3g.qq.com/syzs/subscribe";
const gameassistRegistrations = new Map();
function syzsAttributePayload(guid, qimei, now = Date.now()) {
  const ts = Math.floor(now / 1000);
  return JSON.stringify({
    attr: {
      env_info: {
        abox_version: "5.10.1197.1",
        androws_version: "6.10.7110.578",
        architecture: "x64",
        architecture_machine: "x64",
        client_type: 0,
        cpu_core_number: 8,
        cpu_model: "Intel(R) Core(TM) i7 CPU",
        cpu_vendor: "GenuineIntel",
        directx_version: "",
        graphics_model: "",
        graphics_vendor: "",
        guid,
        hyperv_env_state: 0,
        hyperv_fix_reboot_state: -2,
        hyperv_state: 0,
        image_version: "5.10.7110.148",
        is_auto_pre_download: 1,
        is_open_market: 1,
        is_support_hyperv: 0,
        locale: "zh-CN",
        login_openid: "",
        login_type: "",
        main_version: "6.10.71.12",
        max_disk_size: 0,
        media_channel: "1000282146",
        oem_type: 0,
        physical_cpu_core_number: 8,
        physical_memory: 16,
        qimei,
        region: "CN",
        system_version: "10.0.26300",
        vt_state: 0,
        yyb_install_time: ts,
        yyb_open_time: ts
      },
      ext_info: { cmd_attr: '{"window_status":"1"}' },
      installed_game_list: [],
      running_game_list: []
    },
    guid,
    type: 5
  });
}
function registerGameassistDevice(guid, qimei, timeoutMs = 12e3) {
  return new Promise((resolve, reject) => {
    let socket;
    let settled = false;
    let released = false;
    let acknowledged = false;
    let phase = "connect";
    let ackTimer;
    let pongTimer;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(ackTimer);
      clearTimeout(pongTimer);
      try { socket?.terminate(); } catch {}
      reject(error instanceof Error ? error : new Error(String(error)));
    };
    const release = () => {
      if (released) return;
      released = true;
      clearTimeout(ackTimer);
      clearTimeout(pongTimer);
      try { socket?.terminate(); } catch {}
    };
    const active = () => !released && socket?.readyState === WebSocket.OPEN;
    const sendHeartbeat = () => {
      if (released) return;
      phase = "pong";
      try {
        socket.ping(JSON.stringify({ guid, type: 2 }));
        socket.send(syzsAttributePayload(guid, qimei));
      } catch (error) {
        fail(error);
        return;
      }
      clearTimeout(pongTimer);
      pongTimer = setTimeout(() => fail(new Error("腾讯手游助手设备心跳超时")), Math.min(timeoutMs, 8000));
    };
    try {
      socket = new WebSocket(SYZS_SUBSCRIBE_URL, {
        perMessageDeflate: false,
        handshakeTimeout: 10000,
        maxPayload: 16384,
        headers: {
          Cookie: `guid=${guid}; qimei36=${qimei}`,
          "User-Agent": SYZS_CLIENT_UA
        }
      });
    } catch (error) {
      fail(error);
      return;
    }
    socket.on("open", () => {
      if (released) return;
      try { socket._socket?.unref?.(); } catch {}
      phase = "ack";
      try {
        socket.send(JSON.stringify({ guid, type: 1, qimei36: qimei }));
      } catch (error) {
        fail(error);
        return;
      }
      ackTimer = setTimeout(() => {
        if (settled || released || acknowledged) return;
        if (active()) sendHeartbeat();
        else fail(new Error("腾讯手游助手设备登记连接已断开"));
      }, Math.min(timeoutMs, 8000));
    });
    socket.on("message", (data) => {
      if (released || settled) return;
      let parsed;
      try { parsed = JSON.parse(String(data)); } catch { return; }
      const ret = parsed && (parsed.Ret !== undefined ? parsed.Ret : parsed.ret);
      if (typeof ret !== "number") return;
      if (ret !== 0) {
        fail(new Error(`腾讯手游助手设备登记被拒绝（${ret}）`));
        return;
      }
      if (!acknowledged) {
        acknowledged = true;
        clearTimeout(ackTimer);
        sendHeartbeat();
      }
    });
    socket.on("pong", () => {
      if (released || settled) return;
      clearTimeout(pongTimer);
      if (phase !== "pong") return;
      settled = true;
      const handle = {
        guid,
        qimei,
        active,
        release,
        async check() {
          if (!active()) throw Object.assign(new Error("腾讯手游助手设备连接已断开，请刷新二维码后重试"), { wxStage: "qr_registration" });
        }
      };
      resolve(handle);
    });
    socket.on("error", (error) => {
      if (!settled) fail(error);
    });
    socket.on("close", () => {
      if (!settled) fail(new Error("腾讯手游助手设备登记连接已关闭"));
    });
  });
}
function releaseGameassistRegistration(state, registration) {
  if (!registration) return;
  clearTimeout(registration.cleanupTimer);
  if (gameassistRegistrations.get(state) === registration) gameassistRegistrations.delete(state);
  registration.release();
}
const gameassistChannel = {
  id: "gameassist",
  label: "\u817E\u8BAF\u624B\u6E38\u52A9\u624B",
  description: "\u5FAE\u4FE1\u626B\u7801 \xB7 \u4E0E\u5E94\u7528\u5B9D\u540C\u5BBF\u4E3B",
  hostAppId: HOST_APP_ID,
  canRefresh: true,
  async buildOAuth() {
    const deviceCookies = (0, import_device_identity.getGameassistDeviceCookies)();
    const guid = String(deviceCookies.guid || "");
    const qimei = String(deviceCookies.qimei36 || "");
    const state = (Math.random() * 100).toFixed(14);
    let registration;
    try {
      registration = await registerGameassistDevice(guid, qimei, 12e3);
    } catch (error) {
      throw new import_types.ChannelExchangeError("gameassist", "guid_register", String(error?.message || error).slice(0, 140));
    }
    gameassistRegistrations.set(state, registration);
    const cleanupTimer = setTimeout(() => {
      if (gameassistRegistrations.get(state) === registration) releaseGameassistRegistration(state, registration);
    }, 360000);
    cleanupTimer.unref?.();
    registration.cleanupTimer = cleanupTimer;
    const redirect = `${CALLBACK_URL}?login_type=wx&domain=1&syzs_prefix=`;
    const params = new URLSearchParams({
      appid: OAUTH_APP_ID,
      redirect_uri: redirect,
      response_type: "code",
      scope: SCOPE,
      state,
      fast_login: "1",
      self_redirect: "true",
      style: "black"
    });
    return {
      url: `https://open.weixin.qq.com/connect/qrconnect?${params.toString()}`,
      state,
      headers: {
        "User-Agent": SYZS_CLIENT_UA,
        "Referer": SYZS_QR_REFERER,
        "Accept": BROWSER_ACCEPT
      },
      cookies: deviceCookies
    };
  },
  async exchange(code, ctx) {
    const timeout = ctx.timeoutMs ?? 35e3;
    const params = new URLSearchParams({
      login_type: "wx",
      domain: "1",
      syzs_prefix: "",
      code,
      state: ctx.state
    });
    const callbackUrl = `${CALLBACK_URL}?${params.toString()}`;
    const officialHeaders = {
      "sec-ch-ua": '"Not(A:Brand";v="8", "Chromium";v="144"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-platform": '"Windows"',
      "upgrade-insecure-requests": "1",
      "User-Agent": SYZS_CLIENT_UA,
      "Accept": BROWSER_ACCEPT,
      "Referer": SYZS_AUTH_REFERER,
      "Accept-Language": "en-US,en;q=0.9",
      "Sec-Fetch-Site": "same-site",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Dest": "iframe",
      "Priority": "u=0, i"
    };
    const host = new URL(CALLBACK_URL).hostname;
    const deviceEntries = ctx.jar.entries(host);
    const deviceGuid = String(deviceEntries.get("guid") || "");
    const deviceQimei = String(deviceEntries.get("qimei36") || "");
    let registration = gameassistRegistrations.get(ctx.state);
    if (!registration || !registration.active()) {
      if (deviceGuid && deviceQimei) {
        try {
          registration = await registerGameassistDevice(deviceGuid, deviceQimei, Math.min(timeout, 12e3));
          gameassistRegistrations.set(ctx.state, registration);
        } catch (error) {
          throw new import_types.ChannelExchangeError("gameassist", "guid_register", String(error?.message || error).slice(0, 140));
        }
      } else {
        registration = null;
      }
    }
    let outcome;
    try {
      outcome = await (0, import_callback_probe.probeCallback)(
      "gameassist",
      callbackUrl,
      timeout,
      [
        { name: "syzs-official", headers: officialHeaders, followRedirects: false },
        {
          name: "ref-chrome",
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "Accept": "text/html,application/json",
            "Referer": SYZS_AUTH_REFERER
          },
          followRedirects: true
        },
        { name: "web-minimal", headers: { "User-Agent": "Mozilla/5.0" }, followRedirects: true },
        { name: "syzs-official-follow", headers: officialHeaders, followRedirects: true }
      ],
      (res, jar) => {
        const text = res.body.toString("utf8");
        let json = null;
        if (text.trim().startsWith("{")) {
          try {
            json = JSON.parse(text);
          } catch {
            json = null;
          }
        }
        const fromHtml = json ? /* @__PURE__ */ new Map() : cookiesFromHtml(text);
        const fromJar = jar.entries(host);
        const credential2 = buildCallbackCredential(
          new Map([...fromHtml, ...fromJar]),
          json,
          Date.now()
        );
        if (!credential2.openid || !credential2.accessToken) return null;
        assertScope(credential2.scope);
        return credential2;
      },
      ctx.jar
      );
    } finally {
      releaseGameassistRegistration(ctx.state, registration);
    }
    if (!outcome.ok || !outcome.value) {
      throw new import_types.ChannelExchangeError("gameassist", "oauth_callback", `HTTP ${outcome.status}`);
    }
    const credential = outcome.value;
    const { loginBuffer, hostAppId } = await (0, import_appstore.requestLoginBuffer)(
      { openid: credential.openid, accessToken: credential.accessToken, refreshToken: credential.refreshToken },
      timeout
    );
    return {
      provider: "gameassist",
      openid: credential.openid,
      unionid: "",
      nickname: credential.nickname,
      loginBuffer,
      accessToken: credential.accessToken,
      refreshToken: credential.refreshToken,
      loginType: credential.loginType,
      expiresAt: credential.expiresAt,
      expiresIn: credential.expiresIn,
      observedAt: Date.now(),
      hostAppId,
      providerData: { scope: credential.scope }
    };
  },
  async refresh(credential, ctx) {
    if (!credential.refreshToken) {
      throw new import_types.ChannelExchangeError("gameassist", "refresh_token", "empty token");
    }
    const timeout = ctx.timeoutMs ?? 35e3;
    let tokens = await (0, import_credentials.requestTokenRefresh)(credential, import_credentials.SYZS_REFRESH_URL, "syzslogin", "", timeout);
    if (tokens.code === -109) {
      tokens = await (0, import_credentials.requestTokenRefresh)(credential, import_credentials.SYZS_CHECK_LOGIN_URL, "syzslogin", "", timeout);
    }
    if (tokens.code !== 0) {
      throw new import_types.ChannelExchangeError("gameassist", "refresh_token", "credential response rejected", tokens.code);
    }
    const accessToken = tokens.accessToken || credential.accessToken;
    const refreshToken = tokens.refreshToken || credential.refreshToken;
    const rotated = {
      ...credential,
      accessToken,
      refreshToken,
      expiresIn: tokens.expiresIn,
      expiresAt: Date.now() + tokens.expiresIn * 1e3,
      observedAt: Date.now(),
      providerData: { ...credential.providerData || {}, refreshBusiness: "syzslogin" }
    };
    if (ctx.onRotated) await ctx.onRotated(rotated);
    const { loginBuffer, hostAppId } = await (0, import_appstore.requestLoginBuffer)({ openid: rotated.openid, accessToken, refreshToken }, timeout);
    return { ...rotated, loginBuffer, hostAppId };
  }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  SYZS_CLIENT_UA,
  gameassistChannel
});
