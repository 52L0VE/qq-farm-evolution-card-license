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
var pcmgr_transport_exports = {};
__export(pcmgr_transport_exports, {
  callPcmgr: () => callPcmgr,
  encodeVarint: () => encodeVarint,
  readTopLevel: () => readTopLevel
});
module.exports = __toCommonJS(pcmgr_transport_exports);
var import_node_crypto = __toESM(require("node:crypto"));
var import_http = require("./http");
var import_types = require("./types");
const NATIVE_ENDPOINT = "http://conna.gj.qq.com/";
const NATIVE_PUBLIC_KEY = "MIGJAoGBAL6yyUhfCwUl37nvZ1Y3wqLxdIeuM1HegcWfoyWW9TJ3PF/Y8VSgdyuJjsN14F608TG5SlGagfT+i3j7JMqKI/Bq6F+nMISkgvMtrQ5NDsbGwerhop1R3MRxIjkNW4ZBtkElF3QbR41K1vpXRtl1goTbL1YTEm75EHNlFoDBIverAgMBAAE=";
const MAX_PACKET = 2e6;
const CLIENT_VERSION = 30865;
const ALLOWED_COMMANDS = [20042, 20138];
function encodeVarint(value) {
  let v = BigInt(value);
  const out = [];
  do {
    let byte = Number(v & 0x7fn);
    v >>= 7n;
    if (v) byte |= 128;
    out.push(byte);
  } while (v);
  return Buffer.from(out);
}
function readTopLevel(raw, stage = "rpc") {
  const out = /* @__PURE__ */ new Map();
  let offset = 0;
  while (offset < raw.length) {
    const tagByte = raw[offset++];
    const field = tagByte >> 3;
    const wire = tagByte & 7;
    if (!field) throw new import_types.ChannelExchangeError("pcmgr", stage, "invalid protobuf field");
    if (wire === 0) {
      let value = 0n;
      let shift = 0n;
      while (offset < raw.length) {
        const byte = raw[offset++];
        value |= BigInt(byte & 127) << shift;
        if (!(byte & 128)) break;
        shift += 7n;
      }
      out.set(field, { int: Number(value), big: value });
    } else if (wire === 2) {
      let length = 0n;
      let shift = 0n;
      while (offset < raw.length) {
        const byte = raw[offset++];
        length |= BigInt(byte & 127) << shift;
        if (!(byte & 128)) break;
        shift += 7n;
      }
      const size = Number(length);
      if (!Number.isSafeInteger(size) || size < 0 || offset + size > raw.length) {
        throw new import_types.ChannelExchangeError("pcmgr", stage, "truncated protobuf bytes");
      }
      out.set(field, { bytes: raw.subarray(offset, offset + size) });
      offset += size;
    } else {
      throw new import_types.ChannelExchangeError("pcmgr", stage, `unsupported wire type ${wire}`);
    }
  }
  return out;
}
function u32(value) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(value >>> 0, 0);
  return b;
}
function le32(value) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(value >>> 0, 0);
  return b;
}
function addNonce(iv, seq, response) {
  const nonce = Buffer.from(iv);
  const offset = response ? 4 : 0;
  if (nonce.length < offset + 4) throw new import_types.ChannelExchangeError("pcmgr", "transport", "invalid nonce");
  nonce.writeUInt32LE(nonce.readUInt32LE(offset) + seq >>> 0, offset);
  return nonce;
}
function packetHeader(command, seq, size) {
  const b = Buffer.alloc(56);
  b.writeUInt16BE(11, 0);
  b.writeUInt16BE(command, 2);
  b.writeUInt16BE(56, 4);
  b.writeUInt16BE(20992, 6);
  b.writeUInt32BE(size >>> 0, 8);
  b.writeUInt32BE(seq >>> 0, 12);
  b.writeUInt16BE(1, 40);
  return b;
}
function appendKvBlob(tag, value) {
  return Buffer.concat([Buffer.from([tag, 14, 1]), u32(value.length), value]);
}
const KV_WIDTHS = [0, 1, 1, 2, 2, 4, 4, 8, 8, 4, 8, 16, 20, -1, -1, -1, -1, 4, -1, 0];
function readKvField(raw, offset) {
  if (offset + 2 > raw.length) throw new import_types.ChannelExchangeError("pcmgr", "transport", "truncated bootstrap key");
  const size = raw.readUInt16BE(offset);
  offset += 2;
  if (size < 1 || size > 128 || offset + size + 2 > raw.length) {
    throw new import_types.ChannelExchangeError("pcmgr", "transport", "invalid bootstrap key");
  }
  const name = raw.subarray(offset, offset + size).toString("latin1").replace(/\0+$/, "");
  offset += size;
  const kind = raw[offset];
  offset += 2;
  if (kind >= KV_WIDTHS.length) throw new import_types.ChannelExchangeError("pcmgr", "transport", "invalid bootstrap type");
  let length = KV_WIDTHS[kind];
  if (length <= 0) {
    if (offset + 4 > raw.length) throw new import_types.ChannelExchangeError("pcmgr", "transport", "truncated bootstrap length");
    length = raw.readUInt32BE(offset);
    offset += 4;
  }
  if (length < 0 || offset + length > raw.length) {
    throw new import_types.ChannelExchangeError("pcmgr", "transport", "truncated bootstrap value");
  }
  return { name, value: raw.subarray(offset, offset + length), next: offset + length };
}
function parseBootstrap(raw) {
  if (raw.length < 4) throw new import_types.ChannelExchangeError("pcmgr", "transport", "truncated bootstrap");
  const count = raw.readUInt32BE(0);
  if (count > 64) throw new import_types.ChannelExchangeError("pcmgr", "transport", "oversized bootstrap");
  let offset = 4;
  const out = /* @__PURE__ */ new Map();
  for (let i = 0; i < count; i++) {
    const field = readKvField(raw, offset);
    if (out.has(field.name)) throw new import_types.ChannelExchangeError("pcmgr", "transport", "duplicate bootstrap key");
    out.set(field.name, Buffer.from(field.value));
    offset = field.next;
  }
  if (offset !== raw.length) throw new import_types.ChannelExchangeError("pcmgr", "transport", "trailing bootstrap data");
  return out;
}
async function exchangePacket(packet, timeoutMs) {
  const response = await (0, import_http.httpRequest)(NATIVE_ENDPOINT, null, {
    method: "POST",
    body: packet,
    timeout: timeoutMs,
    followRedirects: false,
    headers: { "Content-Type": "application/octet-stream" }
  });
  if (response.status !== 200) {
    throw new import_types.ChannelExchangeError("pcmgr", "transport", `HTTP ${response.status}`);
  }
  if (!response.body.length || response.body.length > MAX_PACKET) {
    throw new import_types.ChannelExchangeError("pcmgr", "transport", "invalid response size");
  }
  return response.body;
}
function verifyEnvelope(raw, command, seq) {
  if (raw.length < 56 || raw.length > MAX_PACKET || raw.readUInt16BE(0) !== 11 || raw.readUInt16BE(2) !== command || raw.readUInt16BE(4) !== 56 || raw.readUInt32BE(8) !== raw.length || raw.readUInt32BE(12) !== seq >>> 0) {
    throw new import_types.ChannelExchangeError("pcmgr", "transport", "envelope mismatch");
  }
  return raw.subarray(56);
}
function decryptPacket(raw, key, iv, command, seq) {
  const body = verifyEnvelope(raw, command, seq);
  const tag = raw.subarray(24, 40);
  const decipher = import_node_crypto.default.createDecipheriv("aes-128-gcm", key, addNonce(iv, seq, true));
  decipher.setAuthTag(tag);
  let plain;
  try {
    plain = Buffer.concat([decipher.update(body), decipher.final()]);
  } catch {
    throw new import_types.ChannelExchangeError("pcmgr", "transport", "decrypt failed");
  }
  if (plain.length < 64) {
    throw new import_types.ChannelExchangeError("pcmgr", "transport", "response plaintext too short");
  }
  if (plain.readUInt16BE(0) !== 11 || plain.readUInt16BE(2) !== command || plain.readUInt32BE(4) !== seq >>> 0 || plain.readUInt32BE(8) !== plain.length && !(command === 395 && plain.readUInt32BE(8) === 64)) {
    throw new import_types.ChannelExchangeError("pcmgr", "transport", "response header mismatch");
  }
  return plain.subarray(64);
}
async function callPcmgr(command, guid, request, timeoutMs, options = {}) {
  if (!ALLOWED_COMMANDS.includes(command) || guid.length !== 16 || request.length > 1e6) {
    throw new import_types.ChannelExchangeError("pcmgr", "transport", "invalid call");
  }
  const seed = import_node_crypto.default.randomBytes(32);
  let key = Buffer.from(seed.subarray(0, 16));
  let iv = Buffer.from(seed.subarray(16, 28));
  let seq = (seed.readUInt32LE(28) & 2147483646) >>> 0;
  const auth = Buffer.concat([
    u32(5),
    appendKvBlob(1, key),
    appendKvBlob(2, iv),
    Buffer.from([3, 6, 1]),
    le32(seq),
    Buffer.from([4, 8, 1]),
    Buffer.alloc(8),
    appendKvBlob(5, guid)
  ]);
  const publicKey = import_node_crypto.default.createPublicKey({
    key: Buffer.from(NATIVE_PUBLIC_KEY, "base64"),
    format: "der",
    type: "pkcs1"
  });
  const encrypted = import_node_crypto.default.publicEncrypt({ key: publicKey, padding: import_node_crypto.default.constants.RSA_PKCS1_PADDING }, auth);
  const handshake = await exchangePacket(
    Buffer.concat([packetHeader(395, seq, 56 + encrypted.length), encrypted]),
    timeoutMs
  );
  const bootstrap = parseBootstrap(decryptPacket(handshake, key, iv, 395, seq));
  const ret = bootstrap.get("ret");
  if (!ret || ret.length !== 4 || ret.readUInt32LE(0) !== 0) {
    throw new import_types.ChannelExchangeError("pcmgr", "transport", "bootstrap rejected");
  }
  const sessionKey = bootstrap.get("session_key");
  const sessionIv = bootstrap.get("session_aes_iv");
  const sessionId = bootstrap.get("session_id");
  if (!sessionKey || sessionKey.length !== 16 || !sessionIv || sessionIv.length !== 12 || !sessionId || sessionId.length !== 8) {
    throw new import_types.ChannelExchangeError("pcmgr", "transport", "bootstrap missing session");
  }
  key = Buffer.from(sessionKey);
  iv = Buffer.from(sessionIv);
  seq = seq + 1 >>> 0;
  const head = options.legacyHead
    ? Buffer.concat([
      Buffer.from([10, 16]),
      guid,
      Buffer.from([18, 0]),
      Buffer.from([26, 20]),
      Buffer.from("thisisjustatestaccount")
    ])
    : Buffer.concat([
      Buffer.from([10, 16]),
      guid,
      Buffer.from([18, 0]),
      Buffer.from([26, 22]),
      Buffer.from("thisisjustatestaccount")
    ]);
  const body = Buffer.concat([
    Buffer.from([8]),
    encodeVarint(seq),
    Buffer.from([16]),
    encodeVarint(command),
    Buffer.from([26]),
    encodeVarint(head.length),
    head,
    Buffer.from([34]),
    encodeVarint(request.length),
    request
  ]);
  const inner = Buffer.alloc(64);
  inner.writeUInt16BE(11, 0);
  inner.writeUInt16BE(command, 2);
  inner.writeUInt32BE(seq, 4);
  inner.writeUInt32BE(64 + body.length, 8);
  inner.writeUInt32BE(2010, 12);
  inner.writeUInt32BE(seq, 36);
  inner.writeUInt32BE(CLIENT_VERSION, 40);
  inner.writeUInt16BE(1, 60);
  const cipher = import_node_crypto.default.createCipheriv("aes-128-gcm", key, addNonce(iv, seq, false));
  const ciphertext = Buffer.concat([cipher.update(Buffer.concat([inner, body])), cipher.final()]);
  const outer = packetHeader(command, seq, 56 + ciphertext.length);
  sessionId.copy(outer, 16);
  cipher.getAuthTag().copy(outer, 24);
  const response = await exchangePacket(Buffer.concat([outer, ciphertext]), timeoutMs);
  const plain = decryptPacket(response, key, iv, command, seq);
  const outerFields = readTopLevel(plain, "transport");
  if ((outerFields.get(2)?.int ?? 0) !== command) {
    throw new import_types.ChannelExchangeError("pcmgr", "transport", "response command mismatch");
  }
  const innerRaw = outerFields.get(3)?.bytes;
  if (!innerRaw) throw new import_types.ChannelExchangeError("pcmgr", "transport", "response envelope missing");
  const innerFields = readTopLevel(innerRaw, "transport");
  if ((innerFields.get(1)?.int ?? 0) !== seq) {
    throw new import_types.ChannelExchangeError("pcmgr", "transport", "response sequence mismatch");
  }
  for (const field of [2, 3]) {
    const code = innerFields.get(field)?.int ?? 0;
    if (code !== 0) {
      throw new import_types.ChannelExchangeError("pcmgr", "rpc", `command ${command} rejected`, Number(BigInt.asIntN(32, BigInt(code))));
    }
  }
  const data = innerFields.get(4)?.bytes;
  if (!data || !data.length) throw new import_types.ChannelExchangeError("pcmgr", "rpc", "response missing business data");
  return Buffer.from(data);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  callPcmgr,
  encodeVarint,
  readTopLevel
});
