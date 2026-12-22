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
var http_exports = {};
__export(http_exports, {
  CookieJar: () => CookieJar,
  httpRequest: () => httpRequest,
  numericCode: () => numericCode,
  parseJson: () => parseJson
});
module.exports = __toCommonJS(http_exports);
const DEFAULT_UA = "Mozilla/5.0";
const MAX_REDIRECTS = 5;
class CookieJar {
  byDomain = /* @__PURE__ */ new Map();
  domainKey(raw) {
    return String(raw || "").trim().toLowerCase().replace(/^\./, "");
  }
  set(host, name, value, domain) {
    const key = domain ? this.domainKey(domain) : this.domainKey(host);
    if (!key) return;
    let bucket = this.byDomain.get(key);
    if (!bucket) {
      bucket = /* @__PURE__ */ new Map();
      this.byDomain.set(key, bucket);
    }
    bucket.set(name, value);
  }
  get(host, name) {
    const target = this.domainKey(host);
    for (const [domain, bucket] of this.byDomain) {
      if (target === domain || target.endsWith(`.${domain}`)) {
        const value = bucket.get(name);
        if (value !== void 0) return value;
      }
    }
    return void 0;
  }
  /** 读取所有匹配该 host 的 cookie，后写入的覆盖同名项。 */
  entries(host) {
    const target = this.domainKey(host);
    const out = /* @__PURE__ */ new Map();
    for (const [domain, bucket] of this.byDomain) {
      if (target === domain || target.endsWith(`.${domain}`)) {
        for (const [name, value] of bucket) out.set(name, value);
      }
    }
    return out;
  }
  header(rawUrl) {
    let host = "";
    try {
      host = new URL(rawUrl).hostname;
    } catch {
      return "";
    }
    return Array.from(this.entries(host), ([name, value]) => `${name}=${value}`).join("; ");
  }
  absorb(rawUrl, headers) {
    let host = "";
    try {
      host = new URL(rawUrl).hostname;
    } catch {
      return;
    }
    const values = typeof headers.getSetCookie === "function" ? headers.getSetCookie() : headers.get("set-cookie") ? [headers.get("set-cookie")] : [];
    for (const raw of values) {
      const parts = String(raw || "").split(";");
      const pair = parts.shift() || "";
      const separator = pair.indexOf("=");
      if (separator <= 0) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim().replace(/^"([^"]*)"$/, "$1");
      let domain = null;
      for (const attribute of parts) {
        const index = attribute.indexOf("=");
        if (index > 0 && attribute.slice(0, index).trim().toLowerCase() === "domain") {
          domain = attribute.slice(index + 1).trim();
        }
      }
      this.set(host, name, value, domain);
    }
  }
  clear() {
    this.byDomain.clear();
  }
  /** 深拷贝：回调多形态探测时每次尝试都从同一份会话身份出发。 */
  clone() {
    const copy = new CookieJar();
    for (const [domain, bucket] of this.byDomain) {
      copy.byDomain.set(domain, new Map(bucket));
    }
    return copy;
  }
}
async function httpRequest(url, jar, options = {}) {
  const timeout = options.timeout ?? 35e3;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    let currentUrl = url;
    let method = options.method || "GET";
    let body = options.body;
    if (options.followRedirects === false) {
      const headers = new Headers(options.headers);
      if (!headers.has("User-Agent")) headers.set("User-Agent", DEFAULT_UA);
      const cookie = jar ? jar.header(currentUrl) : "";
      if (cookie) headers.set("Cookie", cookie);
      const response = await fetch(currentUrl, { method, body, headers, redirect: "manual", signal: controller.signal });
      if (jar) jar.absorb(currentUrl, response.headers);
      return { status: response.status, body: Buffer.from(await response.arrayBuffer()), headers: response.headers, url: currentUrl };
    }
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const headers = new Headers(options.headers);
      if (!headers.has("User-Agent")) headers.set("User-Agent", DEFAULT_UA);
      const cookie = jar ? jar.header(currentUrl) : "";
      if (cookie) headers.set("Cookie", cookie);
      const response = await fetch(currentUrl, { method, body, headers, redirect: "manual", signal: controller.signal });
      if (jar) jar.absorb(currentUrl, response.headers);
      const location = response.headers.get("location");
      if (response.status < 300 || response.status >= 400 || !location) {
        return {
          status: response.status,
          body: Buffer.from(await response.arrayBuffer()),
          headers: response.headers,
          url: currentUrl
        };
      }
      const next = new URL(location, currentUrl).toString();
      if (response.status === 303 || (response.status === 301 || response.status === 302) && method === "POST") {
        method = "GET";
        body = void 0;
      }
      currentUrl = next;
    }
    throw new Error("Too many redirects");
  } finally {
    clearTimeout(timer);
  }
}
function parseJson(body) {
  const text = body.toString("utf8").trim();
  if (!text) throw new Error("empty response body");
  return JSON.parse(text);
}
function numericCode(value) {
  if (typeof value === "number" && Number.isSafeInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  CookieJar,
  httpRequest,
  numericCode,
  parseJson
});
