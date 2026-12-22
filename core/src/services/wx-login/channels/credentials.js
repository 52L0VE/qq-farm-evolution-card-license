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
var credentials_exports = {};
__export(credentials_exports, {
  AUTH_ACCESS_KEY: () => AUTH_ACCESS_KEY,
  SYZS_CHECK_LOGIN_URL: () => SYZS_CHECK_LOGIN_URL,
  SYZS_REFRESH_URL: () => SYZS_REFRESH_URL,
  YYB_CHECK_LOGIN_URL: () => YYB_CHECK_LOGIN_URL,
  YYB_LOGIN_BUFFER_URL: () => YYB_LOGIN_BUFFER_URL,
  YYB_REFRESH_TOKEN_URL: () => YYB_REFRESH_TOKEN_URL,
  YYB_REFRESH_URL: () => YYB_REFRESH_URL,
  parseTokenResponse: () => parseTokenResponse,
  requestTokenRefresh: () => requestTokenRefresh,
  signBody: () => signBody
});
module.exports = __toCommonJS(credentials_exports);
var import_node_crypto = __toESM(require("node:crypto"));
var import_http = require("./http");
const YYB_HOST = "https://yybadaccess.3g.qq.com";
const YYB_LOGIN_BUFFER_URL = `${YYB_HOST}/pc_yyb_auth/pcyyb_get_wx_login_buffer_auth`;
const YYB_REFRESH_URL = `${YYB_HOST}/pc_yyb/pcyyb_refresh_token`;
const YYB_REFRESH_TOKEN_URL = `${YYB_HOST}/pc_yyb_auth/pcyyb_refresh_token_auth`;
const YYB_CHECK_LOGIN_URL = `${YYB_HOST}/pc_yyb/pcyyb_check_login`;
const SYZS_REFRESH_URL = `${YYB_HOST}/v3/syzs_refresh_token`;
const SYZS_CHECK_LOGIN_URL = `${YYB_HOST}/v3/syzs_check_login`;
const AUTH_ACCESS_KEY = "wgrdg373hy26ww2";
function signBody(body, nonce, timestamp, key) {
  return import_node_crypto.default.createHash("md5").update(`${body}${timestamp}${key}${nonce}`).digest("hex");
}
function firstString(source, ...keys) {
  for (const key of keys) {
    const value = source?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}
function firstInt(source, ...keys) {
  for (const key of keys) {
    const parsed = Number.parseInt(String(source?.[key] ?? ""), 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}
function parseTokenResponse(data) {
  const info = data?.user_info || data?.userInfo || {};
  const expiresIn = firstInt(info, "expires_in", "expiresIn");
  return {
    code: (0, import_http.numericCode)(data?.code),
    message: String(data?.msg || data?.message || "").slice(0, 200),
    accessToken: firstString(info, "access_token", "accessToken"),
    refreshToken: firstString(info, "refresh_token", "refreshToken"),
    openid: firstString(info, "open_id", "openId"),
    loginType: firstString(info, "login_type", "loginType"),
    expiresIn: expiresIn > 0 ? expiresIn : 7200
  };
}
function cleanCookieValue(value) {
  return String(value || "").replace(/[\r\n;]/g, "");
}
async function requestTokenRefresh(tokens, endpoint, business, key, timeoutMs) {
  const body = JSON.stringify({
    userInfo: {
      openId: tokens.openid,
      refreshToken: tokens.refreshToken,
      accessToken: tokens.accessToken,
      loginType: tokens.loginType || "WX"
    }
  });
  const timestamp = String(Date.now());
  const nonce = String(import_node_crypto.default.randomInt(0, 1e4));
  const response = await (0, import_http.httpRequest)(endpoint, null, {
    method: "POST",
    body,
    timeout: timeoutMs,
    headers: {
      "Content-Type": "application/json",
      "Ual-Access-Businessid": business,
      "Ual-Access-Timestamp": timestamp,
      "Ual-Access-Nonce": nonce,
      "Ual-Access-Signature": signBody(body, nonce, timestamp, key),
      "Cookie": `openid=${cleanCookieValue(tokens.openid)}; accesstoken=${cleanCookieValue(tokens.accessToken)}; refreshtoken=${cleanCookieValue(tokens.refreshToken)}`
    }
  });
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`credential endpoint HTTP ${response.status}`);
  }
  return parseTokenResponse((0, import_http.parseJson)(response.body));
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  AUTH_ACCESS_KEY,
  SYZS_CHECK_LOGIN_URL,
  SYZS_REFRESH_URL,
  YYB_CHECK_LOGIN_URL,
  YYB_LOGIN_BUFFER_URL,
  YYB_REFRESH_TOKEN_URL,
  YYB_REFRESH_URL,
  parseTokenResponse,
  requestTokenRefresh,
  signBody
});
