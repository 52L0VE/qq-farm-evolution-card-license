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
var device_identity_exports = {};
__export(device_identity_exports, {
  QQ_COOKIE_DOMAIN: () => QQ_COOKIE_DOMAIN,
  describeDeviceIdentity: () => describeDeviceIdentity,
  getAppstoreDeviceCookies: () => getAppstoreDeviceCookies,
  getDeviceGuid: () => getDeviceGuid,
  getDeviceIdentity: () => getDeviceIdentity,
  getGameassistDeviceCookies: () => getGameassistDeviceCookies,
  hasDeviceIdentity: () => hasDeviceIdentity,
  resetDeviceIdentityCache: () => resetDeviceIdentityCache,
  seedDeviceCookies: () => seedDeviceCookies
});
module.exports = __toCommonJS(device_identity_exports);
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes, randomUUID } = require("node:crypto");
const { getDataFile } = require("../../../config/runtime-paths");
const QQ_COOKIE_DOMAIN = "qq.com";
const IDENTITY_FILE_NAME = "wx-device-identity.json";
const HEX_RE = /^[0-9a-f]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function randomHex(length) {
  return randomBytes(Math.ceil(length / 2)).toString("hex").slice(0, length);
}
function generateIdentity() {
  return {
    guid: randomHex(32),
    qimei36: randomHex(36),
    qimeiUuid42: randomHex(42),
    qimeiFingerprint: randomHex(32),
    qimeiH38: randomHex(38),
    appstoreClientId: randomUUID(),
    gameassistClientId: randomUUID(),
    nuttyUuid: randomUUID(),
    pgvPvid: randomHex(16)
  };
}
function isValidIdentity(value) {
  if (!value || typeof value !== "object") return false;
  return typeof value.guid === "string" && value.guid.length === 32 && HEX_RE.test(value.guid) && typeof value.qimei36 === "string" && value.qimei36.length === 36 && HEX_RE.test(value.qimei36) && typeof value.qimeiUuid42 === "string" && value.qimeiUuid42.length === 42 && HEX_RE.test(value.qimeiUuid42) && typeof value.qimeiFingerprint === "string" && value.qimeiFingerprint.length === 32 && HEX_RE.test(value.qimeiFingerprint) && typeof value.qimeiH38 === "string" && value.qimeiH38.length === 38 && HEX_RE.test(value.qimeiH38) && typeof value.appstoreClientId === "string" && UUID_RE.test(value.appstoreClientId) && typeof value.gameassistClientId === "string" && UUID_RE.test(value.gameassistClientId) && typeof value.nuttyUuid === "string" && UUID_RE.test(value.nuttyUuid) && typeof value.pgvPvid === "string" && value.pgvPvid.length === 16 && HEX_RE.test(value.pgvPvid);
}
let cachedPath = "";
let cachedIdentity = null;
function identityFilePath() {
  return process.env.WX_DEVICE_IDENTITY_FILE ? path.resolve(process.env.WX_DEVICE_IDENTITY_FILE) : getDataFile(IDENTITY_FILE_NAME);
}
function hasDeviceIdentity() {
  try {
    return isValidIdentity(JSON.parse(fs.readFileSync(identityFilePath(), "utf8")));
  } catch {
    return false;
  }
}
function describeDeviceIdentity() {
  return { file: identityFilePath(), present: hasDeviceIdentity() };
}
function getDeviceIdentity() {
  const file = identityFilePath();
  if (cachedIdentity && cachedPath === file) return cachedIdentity;
  let identity = null;
  try {
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
      if (isValidIdentity(parsed)) identity = parsed;
    }
  } catch {
    identity = null;
  }
  if (!identity) {
    identity = generateIdentity();
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `${JSON.stringify(identity, null, 2)}
`, { mode: 384 });
    } catch (error) {
      console.warn("[wx-login-diag] device_identity persist failed", String(error?.message || error).slice(0, 160));
    }
  }
  cachedPath = file;
  cachedIdentity = identity;
  return identity;
}
function resetDeviceIdentityCache() {
  cachedPath = "";
  cachedIdentity = null;
}
function getDeviceGuid() {
  return getDeviceIdentity().guid;
}
function getAppstoreDeviceCookies() {
  const identity = getDeviceIdentity();
  return {
    "yybClient-id": identity.appstoreClientId,
    guid: identity.guid,
    qimei36: identity.qimei36,
    _qimei_uuid42: identity.qimeiUuid42,
    _qimei_fingerprint: identity.qimeiFingerprint,
    _qimei_q36: "",
    _qimei_h38: identity.qimeiH38,
    pkgname: "",
    from_channel: "",
    appid: "wxd44977328b36e647",
    login_from: "platform_login",
    login_method: "fast_login",
    channel: "2700200113",
    wx_sdk_version: "1.0.0.0",
    androws_version: "5.10.8100.6910",
    logintype: "",
    openid: "",
    refreshtoken: "",
    nickname: "",
    head_img_url: "",
    scope: ""
  };
}
function getGameassistDeviceCookies() {
  const identity = getDeviceIdentity();
  return {
    "yybClient-id": identity.gameassistClientId,
    guid: identity.guid,
    syzs_guid: identity.guid,
    pcyyb_guid: identity.guid,
    qimei36: identity.qimei36,
    nutty_uuid: identity.nuttyUuid,
    pgv_pvid: identity.pgvPvid,
    appid: "wxef99873dbfab493c",
    syzs_prefix: "",
    login_from: "platform_login",
    login_method: "fast_login",
    pkgname: "",
    from_channel: "",
    channel: "700207455",
    wx_sdk_version: "1.0.0.0",
    androws_version: "6.10.7110.578",
    logintype: "",
    openid: "",
    refreshtoken: "",
    nickname: "",
    head_img_url: "",
    scope: ""
  };
}
function seedDeviceCookies(jar, cookies) {
  for (const [name, value] of Object.entries(cookies)) {
    jar.set(QQ_COOKIE_DOMAIN, name, value, QQ_COOKIE_DOMAIN);
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  QQ_COOKIE_DOMAIN,
  describeDeviceIdentity,
  getAppstoreDeviceCookies,
  getDeviceGuid,
  getDeviceIdentity,
  getGameassistDeviceCookies,
  hasDeviceIdentity,
  resetDeviceIdentityCache,
  seedDeviceCookies
});
