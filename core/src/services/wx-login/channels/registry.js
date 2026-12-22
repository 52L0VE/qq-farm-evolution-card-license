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
var registry_exports = {};
__export(registry_exports, {
  CHANNELS: () => CHANNELS,
  defaultChannel: () => defaultChannel,
  getChannel: () => getChannel,
  isChannelAvailable: () => isChannelAvailable,
  listChannels: () => listChannels
});
module.exports = __toCommonJS(registry_exports);
var import_appstore = require("./appstore");
var import_appstore2 = require("./appstore2");
var import_gameassist = require("./gameassist");
var import_qbbrowser = require("./qbbrowser");
var import_ldplayer = require("./ldplayer");
var import_pcmgr = require("./pcmgr");
const CHANNELS = {
  appstore: import_appstore.appstoreChannel,
  appstore2: import_appstore2.appstore2Channel,
  gameassist: import_gameassist.gameassistChannel,
  qbbrowser: import_qbbrowser.qbbrowserChannel,
  ldplayer: import_ldplayer.ldplayerChannel,
  pcmgr: import_pcmgr.pcmgrChannel
};
const DEFAULT_CHANNEL = "appstore2";
const CHANNEL_ORDER = ["appstore", "appstore2", "gameassist", "ldplayer", "qbbrowser", "pcmgr"];
const UNAVAILABLE = ["qbbrowser", "pcmgr"];
function isChannelId(value) {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CHANNELS, value);
}
function getChannel(channelId) {
  const configured = String(process.env.WX_SCAN_CHANNEL || "").trim().toLowerCase();
  if (isChannelId(channelId)) return CHANNELS[channelId];
  if (isChannelId(configured)) return CHANNELS[configured];
  return CHANNELS[DEFAULT_CHANNEL];
}
function listChannels() {
  return CHANNEL_ORDER.map((id) => {
    const channel = CHANNELS[id];
    return {
      id,
      label: channel.label,
      description: channel.description,
      can_refresh: channel.canRefresh,
      host_app_id: channel.hostAppId,
      available: !UNAVAILABLE.includes(id)
    };
  });
}
function isChannelAvailable(channelId) {
  return isChannelId(channelId) && !UNAVAILABLE.includes(channelId);
}
function defaultChannel() {
  return getChannel().id;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  CHANNELS,
  defaultChannel,
  getChannel,
  isChannelAvailable,
  listChannels
});
