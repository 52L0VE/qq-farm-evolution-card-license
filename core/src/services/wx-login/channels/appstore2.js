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
var appstore2_exports = {};
__export(appstore2_exports, {
  appstore2Channel: () => appstore2Channel
});
module.exports = __toCommonJS(appstore2_exports);
var import_qr_flow = require("../appstore2/qr-flow");
const appstore2Channel = {
  id: "appstore2",
  label: "\u5E94\u7528\u5B9D2",
  description: "\u5FAE\u4FE1\u626B\u7801 \xB7 \u65B0\u94FE\u8DEF\uFF08\u72EC\u7ACB\u7EED\u671F\uFF09",
  hostAppId: import_qr_flow.APPSTORE2_OAUTH_APP_ID,
  canRefresh: true,
  buildOAuth() {
    throw new Error("\u5E94\u7528\u5B9D2\u4F7F\u7528\u72EC\u7ACB\u626B\u7801\u4F1A\u8BDD\uFF0C\u4E0D\u80FD\u8D70\u65E7 buildOAuth \u6D41\u7A0B");
  },
  exchange(_code, _ctx) {
    throw new Error("\u5E94\u7528\u5B9D2\u4F7F\u7528\u72EC\u7ACB\u6388\u6743\u5151\u6362\u6D41\u7A0B\uFF0C\u4E0D\u80FD\u8D70\u65E7 exchange \u6D41\u7A0B");
  },
  refresh(credential, ctx) {
    return (0, import_qr_flow.refreshAppstore2Credential)(credential, ctx);
  },
  refreshTokensOnly(credential, ctx) {
    return (0, import_qr_flow.refreshAppstore2TokensOnly)(credential, ctx);
  },
  login: (0, import_qr_flow.createAppstore2LoginStrategy)()
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  appstore2Channel
});
