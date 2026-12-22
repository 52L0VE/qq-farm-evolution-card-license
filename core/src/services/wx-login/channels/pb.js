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
var pb_exports = {};
__export(pb_exports, {
  decode: () => decode,
  pbBytes: () => pbBytes,
  pbMessage: () => pbMessage,
  pbVarint: () => pbVarint,
  readInt32: () => readInt32,
  tag: () => tag,
  writeVarint: () => writeVarint
});
module.exports = __toCommonJS(pb_exports);
function writeVarint(value) {
  let v = BigInt(value);
  if (v < 0n) v = BigInt.asUintN(64, v);
  const out = [];
  do {
    let byte = Number(v & 0x7fn);
    v >>= 7n;
    if (v) byte |= 128;
    out.push(byte);
  } while (v);
  return Buffer.from(out);
}
function tag(field, wire) {
  return writeVarint(field * 8 + wire);
}
function pbVarint(field, value) {
  return Buffer.concat([tag(field, 0), writeVarint(value)]);
}
function pbBytes(field, value) {
  const data = Buffer.isBuffer(value) ? value : Buffer.from(value, "utf8");
  return Buffer.concat([tag(field, 2), writeVarint(data.length), data]);
}
function pbMessage(field, parts) {
  return pbBytes(field, Buffer.concat(parts));
}
function readVarint(raw, offset) {
  let result = 0n;
  let shift = 0n;
  for (let i = offset; i < raw.length; i++) {
    const byte = raw[i];
    result |= BigInt(byte & 127) << shift;
    if (!(byte & 128)) return [result, i + 1];
    shift += 7n;
    if (shift > 63n) break;
  }
  throw new Error("truncated protobuf varint");
}
function decode(raw) {
  const map = /* @__PURE__ */ new Map();
  let offset = 0;
  while (offset < raw.length) {
    const [key, next] = readVarint(raw, offset);
    offset = next;
    const field = Number(key >> 3n);
    const wire = Number(key & 7n);
    if (field <= 0) throw new Error("invalid protobuf field");
    if (map.has(field)) throw new Error(`duplicate protobuf field ${field}`);
    if (wire === 0) {
      const [value, end] = readVarint(raw, offset);
      offset = end;
      map.set(field, { wire: 0, n: value });
    } else if (wire === 2) {
      const [length, start] = readVarint(raw, offset);
      offset = start;
      const size = Number(length);
      if (!Number.isSafeInteger(size) || size < 0 || start + size > raw.length) {
        throw new Error("truncated protobuf bytes");
      }
      map.set(field, { wire: 2, b: raw.subarray(start, start + size) });
      offset = start + size;
    } else if (wire === 5) {
      if (offset + 4 > raw.length) throw new Error("truncated protobuf fixed32");
      map.set(field, { wire: 0, n: BigInt(raw.readUInt32LE(offset)) });
      offset += 4;
    } else if (wire === 1) {
      if (offset + 8 > raw.length) throw new Error("truncated protobuf fixed64");
      map.set(field, { wire: 0, n: raw.readBigUInt64LE(offset) });
      offset += 8;
    } else {
      throw new Error(`unsupported protobuf wire type ${wire}`);
    }
  }
  return {
    get: (field) => map.get(field),
    has: (field) => map.has(field),
    bytes(field) {
      const v = map.get(field);
      return v && v.wire === 2 ? v.b : void 0;
    },
    int(field) {
      const v = map.get(field);
      return v && v.wire === 0 && v.n !== void 0 ? Number(v.n) : void 0;
    }
  };
}
function readInt32(fields, field) {
  const value = fields.get(field);
  if (!value || value.wire !== 0 || value.n === void 0) return null;
  return Number(BigInt.asIntN(32, value.n));
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  decode,
  pbBytes,
  pbMessage,
  pbVarint,
  readInt32,
  tag,
  writeVarint
});
