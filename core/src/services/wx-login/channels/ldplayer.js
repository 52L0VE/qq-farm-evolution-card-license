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
var ldplayer_exports = {};
__export(ldplayer_exports, {
  ldplayerChannel: () => ldplayerChannel
});
module.exports = __toCommonJS(ldplayer_exports);
var import_node_crypto = __toESM(require("node:crypto"));
var import_http = require("./http");
var import_types = require("./types");
const OAUTH_APP_ID = "wx56135c126042c9e7";
const HOST_APP_ID = "wx56135c126042c9e7";
const CALLBACK_URL = "https://www.ldmnq.com/ldy/pcbox/tencent-login.html";
const EXCHANGE_URL = "https://game-service.ldmnq.com/mini-game/wechat/login";
const ldplayerChannel = {
  id: "ldplayer",
  label: "\u96F7\u7535\u6A21\u62DF\u5668",
  description: "\u5FAE\u4FE1\u626B\u7801 \xB7 \u4E00\u6B21\u6027\u7968\u636E",
  hostAppId: HOST_APP_ID,
  canRefresh: false,
  buildOAuth() {
    const state = `ld${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    const params = new URLSearchParams({
      appid: OAUTH_APP_ID,
      redirect_uri: CALLBACK_URL,
      response_type: "code",
      scope: "snsapi_login,snsapi_runtime_pcsdk",
      state,
      self_redirect: "true"
    });
    return { url: `https://open.weixin.qq.com/connect/qrconnect?${params.toString()}`, state };
  },
  async exchange(code, ctx) {
    const timeout = ctx.timeoutMs ?? 35e3;
    const response = await (0, import_http.httpRequest)(`${EXCHANGE_URL}?code=${encodeURIComponent(code)}`, null, {
      method: "POST",
      timeout,
      headers: {
        "Accept": "application/json",
        "Origin": "https://www.ldmnq.com",
        "Referer": CALLBACK_URL
      }
    });
    if (response.status < 200 || response.status >= 300) {
      throw new import_types.ChannelExchangeError("ldplayer", "login_buffer", `HTTP ${response.status}`);
    }
    let data;
    try {
      data = (0, import_http.parseJson)(response.body);
    } catch {
      throw new import_types.ChannelExchangeError("ldplayer", "login_buffer", "invalid JSON response");
    }
    const code2 = (0, import_http.numericCode)(data?.code);
    if (code2 !== 200) {
      throw new import_types.ChannelExchangeError("ldplayer", "login_buffer", "credential response rejected", code2);
    }
    const loginBuffer = typeof data?.data === "string" ? data.data.trim() : "";
    if (!loginBuffer) throw new import_types.ChannelExchangeError("ldplayer", "login_buffer", "missing login buffer");
    const hostAppId = (0, import_types.loginBufferHostAppId)(loginBuffer);
    if (!hostAppId) throw new import_types.ChannelExchangeError("ldplayer", "login_buffer", "unreadable login buffer");
    if (hostAppId !== HOST_APP_ID) {
      throw new import_types.ChannelExchangeError("ldplayer", "login_buffer", "unexpected host app id");
    }
    const now = Date.now();
    return {
      provider: "ldplayer",
      // 雷电只签发票据，不回传微信身份；用票据摘要做稳定标识，重扫即视为新账号。
      openid: `ld:${import_node_crypto.default.createHash("sha256").update(loginBuffer).digest("hex").slice(0, 16)}`,
      unionid: "",
      nickname: "",
      loginBuffer,
      accessToken: "",
      refreshToken: "",
      loginType: "WX",
      // 票据本身不带过期时间；上游实测 10 分钟量级就可能失效，按保守值记。
      expiresIn: 600,
      expiresAt: now + 600 * 1e3,
      observedAt: now,
      hostAppId
    };
  }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ldplayerChannel
});
