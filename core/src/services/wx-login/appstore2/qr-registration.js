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
var qr_registration_exports = {};
__export(qr_registration_exports, {
  assertRegistration: () => assertRegistration,
  registerQrSession: () => registerQrSession
});
module.exports = __toCommonJS(qr_registration_exports);
var import_node_crypto = __toESM(require("node:crypto"));
var import_ws = __toESM(require("ws"));
const SESSION_REGISTRY_URL = "wss://yybadaccessuse.3g.qq.com/pcyyb/subscribe";
const DEFAULT_TIMEOUT_MS = 12e3;
const defaultConnect = (url) => new import_ws.default(url, {
  perMessageDeflate: false,
  handshakeTimeout: 1e4,
  maxPayload: 8192
});
function unrefUnderlyingSocket(socket) {
  try {
    if (typeof socket?._socket?.unref === "function") socket._socket.unref();
  } catch {
  }
}
function registerQrSession(options = {}) {
  const {
    connect = defaultConnect,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    createGuid = () => import_node_crypto.default.randomBytes(16).toString("hex")
  } = options;
  const guid = createGuid();
  return new Promise((resolve, reject) => {
    let socket;
    let sent = false;
    let ready = false;
    let released = false;
    let timer;
    const release = () => {
      if (released) return;
      released = true;
      if (timer) clearTimeout(timer);
      if (!ready) {
        reject(Object.assign(
          new Error("\u5FAE\u4FE1\u626B\u7801\u4F1A\u8BDD\u6CE8\u518C\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u65B0\u83B7\u53D6\u4E8C\u7EF4\u7801"),
          { wxStage: "qr_registration" }
        ));
      }
      try {
        if (socket && socket.readyState !== import_ws.default.CLOSED) socket.terminate();
      } catch {
      }
    };
    timer = setTimeout(release, timeoutMs);
    if (typeof timer.unref === "function") timer.unref();
    try {
      socket = connect(SESSION_REGISTRY_URL);
      socket.on("error", release);
      socket.once("close", release);
      socket.once("open", () => {
        if (released) return;
        try {
          sent = true;
          unrefUnderlyingSocket(socket);
          socket.ping(JSON.stringify({ guid, type: 2 }));
        } catch {
          release();
        }
      });
      socket.once("pong", () => {
        if (released || !sent) return release();
        if (timer) clearTimeout(timer);
        ready = true;
        resolve({
          guid,
          release,
          active: () => !released && socket?.readyState === import_ws.default.OPEN
        });
      });
    } catch {
      release();
    }
  });
}
function assertRegistration(session) {
  if (session.registration && !session.registration.active()) {
    throw Object.assign(new Error("\u5FAE\u4FE1\u626B\u7801\u8FDE\u63A5\u5DF2\u65AD\u5F00\uFF0C\u8BF7\u5237\u65B0\u4E8C\u7EF4\u7801\u540E\u91CD\u65B0\u626B\u7801"), {
      wxStage: "qr_registration"
    });
  }
}
module.exports = {
  SESSION_REGISTRY_URL,
  DEFAULT_TIMEOUT_MS,
  registerQrSession,
  assertRegistration
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  assertRegistration,
  registerQrSession
});
