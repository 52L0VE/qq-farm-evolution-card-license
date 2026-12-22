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
var ws_exports = {};
__export(ws_exports, {
  encodeClientFrame: () => encodeClientFrame,
  parseWsUrl: () => parseWsUrl,
  wsPing: () => wsPing,
  wsRoundTrip: () => wsRoundTrip
});
module.exports = __toCommonJS(ws_exports);
var import_node_crypto = __toESM(require("node:crypto"));
var import_node_net = __toESM(require("node:net"));
var import_node_tls = __toESM(require("node:tls"));
function parseWsUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`invalid WebSocket URL: ${rawUrl}`);
  }
  if (parsed.protocol !== "wss:" && parsed.protocol !== "ws:") {
    throw new Error(`unsupported WebSocket scheme: ${parsed.protocol}`);
  }
  const port = parsed.port ? Number(parsed.port) : parsed.protocol === "wss:" ? 443 : 80;
  if (!Number.isSafeInteger(port) || port <= 0) throw new Error(`invalid WebSocket port: ${parsed.port}`);
  return {
    host: parsed.hostname,
    port,
    path: `${parsed.pathname}${parsed.search}` || "/",
    tls: parsed.protocol === "wss:"
  };
}
function encodeClientFrame(opcode, payload) {
  const mask = import_node_crypto.default.randomBytes(4);
  const masked = Buffer.from(payload);
  for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i & 3];
  const header = [128 | opcode];
  if (payload.length < 126) {
    header.push(128 | payload.length);
  } else if (payload.length <= 65535) {
    header.push(128 | 126, payload.length >> 8, payload.length & 255);
  } else {
    header.push(128 | 127);
    const big = Buffer.alloc(8);
    big.writeUInt32BE(payload.length >>> 0, 4);
    header.push(...big);
  }
  return Buffer.concat([Buffer.from(header), Buffer.from(mask), masked]);
}
function wsRoundTrip(rawUrl, opcode, payload, expectOpcode, timeoutMs) {
  const target = parseWsUrl(rawUrl);
  return new Promise((resolve, reject) => {
    let settled = false;
    let socket;
    const finish = (error, reply) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket?.destroy();
      if (error) reject(error);
      else resolve(reply);
    };
    const timer = setTimeout(() => finish(new Error("WebSocket round trip timed out")), timeoutMs);
    const open = target.tls ? import_node_tls.default.connect({ host: target.host, port: target.port, servername: target.host }) : import_node_net.default.connect({ host: target.host, port: target.port });
    socket = open;
    open.on("error", (error) => finish(error));
    open.on("connect", () => {
      if (!target.tls) handshake();
    });
    const tlsSocket = open;
    tlsSocket.on("secureConnect", () => handshake());
    let handshakeDone = false;
    let buffer = Buffer.alloc(0);
    function handshake() {
      if (handshakeDone) return;
      const key = import_node_crypto.default.randomBytes(16).toString("base64");
      const request = [
        `GET ${target.path} HTTP/1.1`,
        `Host: ${target.host}`,
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Key: ${key}`,
        "Sec-WebSocket-Version: 13",
        "\r\n"
      ].join("\r\n");
      open.write(request);
    }
    open.on("data", (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!handshakeDone) {
        const end = buffer.indexOf("\r\n\r\n");
        if (end < 0) return;
        const head = buffer.subarray(0, end).toString("utf8");
        if (!/^HTTP\/1\.1 101\b/m.test(head)) {
          finish(new Error(`WebSocket handshake rejected: ${head.split("\r\n")[0]}`));
          return;
        }
        handshakeDone = true;
        buffer = buffer.subarray(end + 4);
        open.write(encodeClientFrame(opcode, payload));
      }
      if (buffer.length < 2) return;
      const opcode0 = buffer[0] & 15;
      if (opcode0 === 8) {
        finish(new Error("WebSocket closed by server before reply"));
        return;
      }
      const len0 = buffer[1] & 127;
      let offset = 2;
      let length = len0;
      if (len0 === 126) {
        if (buffer.length < 4) return;
        length = buffer.readUInt16BE(2);
        offset = 4;
      } else if (len0 === 127) {
        if (buffer.length < 10) return;
        const high = buffer.readUInt32BE(2);
        const low = buffer.readUInt32BE(6);
        if (high > 0) {
          finish(new Error("WebSocket frame too large"));
          return;
        }
        length = low;
        offset = 10;
      }
      if (buffer.length < offset + length) return;
      const replyPayload = buffer.subarray(offset, offset + length);
      if (opcode0 !== expectOpcode) {
        finish(new Error(`unexpected WebSocket reply opcode: ${opcode0}`));
        return;
      }
      finish(null, { opcode: opcode0, payload: Buffer.from(replyPayload) });
    });
  });
}
function wsPing(url, payload, timeoutMs) {
  return wsRoundTrip(url, 9, Buffer.from(payload, "utf8"), 10, timeoutMs).then((reply) => reply.payload);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  encodeClientFrame,
  parseWsUrl,
  wsPing,
  wsRoundTrip
});
