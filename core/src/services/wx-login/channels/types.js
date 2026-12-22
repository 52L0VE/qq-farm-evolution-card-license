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
var types_exports = {};
__export(types_exports, {
  CHANNEL_IDS: () => CHANNEL_IDS,
  ChannelExchangeError: () => ChannelExchangeError,
  loginBufferHostAppId: () => loginBufferHostAppId
});
module.exports = __toCommonJS(types_exports);
const CHANNEL_IDS = ["appstore", "appstore2", "gameassist", "qbbrowser", "ldplayer", "pcmgr"];
class ChannelExchangeError extends Error {
  stage;
  provider;
  code;
  constructor(provider, stage, message, code = null) {
    super(`[${provider}] ${stage}: ${message}`);
    this.name = "ChannelExchangeError";
    this.provider = provider;
    this.stage = stage;
    this.code = code;
  }
}
function loginBufferHostAppId(loginBuffer) {
  if (!loginBuffer) return "";
  let raw;
  try {
    raw = Buffer.from(loginBuffer, "base64");
  } catch {
    return "";
  }
  let offset = 0;
  while (offset < raw.length) {
    const tagByte = raw[offset++];
    const field = tagByte >> 3;
    const wire = tagByte & 7;
    if (wire === 0) {
      while (offset < raw.length && raw[offset] & 128) offset++;
      offset++;
      continue;
    }
    if (wire !== 2 || offset >= raw.length) return "";
    let length = 0n;
    let shift = 0n;
    while (offset < raw.length) {
      const byte = raw[offset++];
      length |= BigInt(byte & 127) << shift;
      if (!(byte & 128)) break;
      shift += 7n;
    }
    const size = Number(length);
    if (!Number.isSafeInteger(size) || size < 0 || offset + size > raw.length) return "";
    if (field === 3) return raw.subarray(offset, offset + size).toString("utf8");
    offset += size;
  }
  return "";
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  CHANNEL_IDS,
  ChannelExchangeError,
  loginBufferHostAppId
});
