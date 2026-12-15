"use strict";
const __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WxLoginService = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const { registerQrSession } = require("./qr-registration");
const { getNativeWxLoginCode } = require("./native-protocol");
function asRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value)
        ? value
        : {};
}
const QR_CONNECT_URL = "https://open.weixin.qq.com/connect/qrconnect";
const QR_IMAGE_BASE = "https://open.weixin.qq.com/connect/qrcode/";
const QR_POLL_URL = "https://long.open.weixin.qq.com/connect/l/qrconnect";
const CALLBACK_URL = "https://yybadaccess.3g.qq.com/pc_yyb/pcyyb_oauth";
const LOGIN_BUFFER_URL = "https://yybadaccess.3g.qq.com/pc_yyb_auth/pcyyb_get_wx_login_buffer_auth";
const REFRESH_TOKEN_URL = "https://yybadaccess.3g.qq.com/pc_yyb_auth/pcyyb_refresh_token_auth";
const YYB_CHECK_LOGIN_URL = "https://yybadaccess.3g.qq.com/pc_yyb/pcyyb_check_login";
const GAMEASSIST_APP_ID = "wxef99873dbfab493c";
const GAMEASSIST_CALLBACK_URL = "https://yybadaccess.3g.qq.com/syzslogin/syzs_oauth";
const SYZS_REFRESH_URL = "https://yybadaccess.3g.qq.com/v3/syzs_refresh_token";
const SYZS_CHECK_LOGIN_URL = "https://yybadaccess.3g.qq.com/v3/syzs_check_login";
const GAMEASSIST_EXPIRES_IN_SECONDS = 30 * 86400;
const USER_INFO_URL = "https://yybadaccess.3g.qq.com/pc_yyb/pcyyb_get_user_info";
const OAUTH_APP_ID = "wxd44977328b36e647";
const USER_AGENT = "Mozilla/5.0";
const LOGIN_BUFFER_ACCESS_KEY = "wgrdg373hy26ww2";
const DEFAULT_CREDENTIAL_EXPIRES_IN_SECONDS = 7200;
function resolveProvider(channelId) {
    const configured = typeof process !== "undefined" && process.env ? process.env.WX_SCAN_CHANNEL : "";
    const value = String(channelId || configured || "").trim().toLowerCase();
    return value === "gameassist" ? "gameassist" : "appstore";
}
function pickString(source, ...keys) {
    const record = source && typeof source === "object" ? source : {};
    for (const key of keys) {
        const value = record[key];
        if (typeof value === "string" && value.trim())
            return value.trim();
    }
    return "";
}
function pickPositiveInt(source, ...keys) {
    const record = source && typeof source === "object" ? source : {};
    for (const key of keys) {
        const parsed = Number.parseInt(String(record[key] ?? ""), 10);
        if (Number.isFinite(parsed) && parsed > 0)
            return parsed;
    }
    return 0;
}
function toRelativeSeconds(value, now) {
    if (!value)
        return 0;
    if (value > 1e12)
        return Math.max(1, Math.round((value - now) / 1000));
    if (value > 1e9)
        return Math.max(1, Math.round(value - now / 1000));
    return Math.round(value);
}
function parseCookieText(raw) {
    const out = new Map();
    for (const piece of String(raw || "").split(";")) {
        const index = piece.indexOf("=");
        if (index <= 0)
            continue;
        out.set(piece.slice(0, index).trim().toLowerCase(), piece.slice(index + 1).trim().replace(/^"([^"]*)"$/, "$1"));
    }
    return out;
}
function cookiesFromHtml(html) {
    const out = new Map();
    const pattern = /document\.cookie\s*=\s*["']([^"']+)["']/g;
    let match;
    while ((match = pattern.exec(html)) !== null) {
        for (const [name, value] of parseCookieText(match[1]))
            out.set(name, value);
    }
    return out;
}
function cookieHeader(cookies) {
    return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}
function storeCookies(cookies, headers) {
    const headerValue = headers.get("set-cookie");
    const extendedHeaders = headers;
    const values = typeof extendedHeaders.getSetCookie === "function"
        ? extendedHeaders.getSetCookie()
        : headerValue ? [headerValue] : [];
    for (const value of values) {
        const pair = value.split(";", 1)[0].trim();
        const separator = pair.indexOf("=");
        if (separator > 0)
            cookies.set(pair.slice(0, separator), pair.slice(separator + 1).trim().replace(/^"([^"]*)"$/, "$1"));
    }
}
async function request(url, cookies, init = {}, timeout = 35e3) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        let currentUrl = url;
        let method = init.method || "GET";
        let body = init.body;
        for (let redirects = 0; redirects <= 5; redirects++) {
            const headers = new Headers(init.headers);
            if (!headers.has("User-Agent"))
                headers.set("User-Agent", USER_AGENT);
            if (cookies.size && !headers.has("Cookie"))
                headers.set("Cookie", cookieHeader(cookies));
            const response = await fetch(currentUrl, { ...init, method, body, headers, redirect: "manual", signal: controller.signal });
            storeCookies(cookies, response.headers);
            const location = response.headers.get("location");
            if (init.redirect === "manual" || response.status < 300 || response.status >= 400 || !location) {
                return { status: response.status, body: Buffer.from(await response.arrayBuffer()), headers: response.headers };
            }
            const next = new URL(location, currentUrl);
            if (next.origin !== new URL(currentUrl).origin && init.allowCrossOriginRedirects !== true)
                throw new Error("微信登录请求发生跨站跳转，请重新获取二维码");
            currentUrl = next.toString();
            if (response.status === 303 || (response.status === 301 || response.status === 302) && method === "POST") {
                method = "GET";
                body = void 0;
            }
        }
        throw new Error("Too many redirects while contacting WeChat");
    }
    finally {
        clearTimeout(timer);
    }
}
function positiveSeconds(value, fallback = DEFAULT_CREDENTIAL_EXPIRES_IN_SECONDS) {
    const seconds = Number.parseInt(String(value || ""), 10);
    return Number.isFinite(seconds) && seconds > 0 ? seconds : fallback;
}
function pickLoginBuffer(data) {
    const source = asRecord(data);
    const snake = asRecord(asRecord(asRecord(source.ext_info).list_s).login_buffer).value;
    const camel = asRecord(asRecord(asRecord(source.extInfo).listS).loginBuffer).value;
    const value = (Array.isArray(snake) ? snake[0] : undefined)
        || (Array.isArray(camel) ? camel[0] : undefined)
        || "";
    return typeof value === "string" ? value : "";
}
async function createGameAssistQrSession() {
    // 腾讯手游助手扫码：state 仅接受数字；回调走 syzslogin/syzs_oauth。
    const state = String(Math.floor(Math.random() * 9e15) + 1e15);
    const redirect = `${GAMEASSIST_CALLBACK_URL}?login_type=wx&domain=1&syzs_prefix=`;
    const params = new URLSearchParams({
        appid: GAMEASSIST_APP_ID,
        redirect_uri: redirect,
        response_type: "code",
        scope: "snsapi_login,snsapi_runtime_pcsdk",
        state,
        fast_login: "1",
        self_redirect: "true",
        style: "black",
    });
    const cookies = new Map();
    const page = await request(`${QR_CONNECT_URL}?${params}`, cookies);
    if (page.status < 200 || page.status >= 300)
        throw new Error(`Unable to create WeChat QR session (HTTP ${page.status})`);
    const uuid = /\/connect\/qrcode\/([^"'>\s]+)/.exec(page.body.toString("utf8"))?.[1];
    if (!uuid)
        throw new Error("Unable to parse the WeChat QR session");
    const qr = await request(`${QR_IMAGE_BASE}${encodeURIComponent(uuid)}`, cookies);
    if (qr.status < 200 || qr.status >= 300)
        throw new Error(`Unable to download WeChat QR image (HTTP ${qr.status})`);
    return { session: { cookies, uuid, state, provider: "gameassist" }, qr: qr.body };
}
async function exchangeLoginBuffer(session) {
    const openid = session.openid;
    const accessToken = session.accesstoken;
    const refreshToken = session.refreshtoken || "";
    const loginType = session.loginType || "WX";
    const expiresIn = session.credentialExpiresIn;
    const credentialExpiresAt = session.credentialExpiresAt;
    const payload = JSON.stringify({ extInfo: { listS: { unionid: { value: [openid] }, user_id: { value: [openid] }, access_token: { value: [accessToken] } }, listI: { user_type: { value: [0] } } } });
    const timestamp = String(Date.now());
    const nonce = String(node_crypto_1.default.randomInt(1e3, 1e4));
    const signature = node_crypto_1.default.createHash("md5").update(`${payload}${timestamp}${LOGIN_BUFFER_ACCESS_KEY}${nonce}`).digest("hex");
    const response = await request(LOGIN_BUFFER_URL, new Map(), {
        method: "POST",
        body: payload,
        headers: {
            "Content-Type": "application/json",
            "Ual-Access-Businessid": "pc_yyb_auth",
            "Ual-Access-Timestamp": timestamp,
            "Ual-Access-Nonce": nonce,
            "Ual-Access-Signature": signature,
            "Cookie": `openid=${openid}; accesstoken=${accessToken}; refreshtoken=${refreshToken}`,
        }
    });
    if (response.status < 200 || response.status >= 300)
        throw new Error(`Unable to obtain WeChat login buffer (HTTP ${response.status})`);
    const data = asRecord(JSON.parse(response.body.toString("utf8")));
    const loginBuffer = data.code === 0 ? pickLoginBuffer(data) : "";
    if (typeof loginBuffer !== "string" || !loginBuffer) {
        throw credentialResponseError("login_buffer", data);
    }
    session.cookies.clear();
    session.openid = openid;
    session.accesstoken = accessToken;
    session.refreshtoken = refreshToken;
    session.loginBuffer = loginBuffer;
    session.loginType = loginType;
    session.credentialExpiresIn = expiresIn;
    session.credentialExpiresAt = credentialExpiresAt;
    session.refreshTokenObservedAt = refreshToken ? Date.now() : 0;
    return { openid, loginBuffer };
}
async function confirmGameAssist(session) {
    if (session.loginBuffer && session.openid)
        return { openid: session.openid, loginBuffer: session.loginBuffer };
    if (!session.oauthCallbackComplete) {
        if (session.oauthCallbackAttempted)
            throw Object.assign(new Error("扫码授权会话已失效，请重新获取二维码"), { wxStage: "oauth_callback" });
        if (!session.oauthCode)
            throw new Error("Waiting for scan authorization");
        const state = String(session.state || "");
        const code = session.oauthCode;
        session.oauthCallbackAttempted = true;
        session.oauthCode = void 0;
        const params = new URLSearchParams({ login_type: "wx", domain: "1", syzs_prefix: "", code, state });
        const response = await request(`${GAMEASSIST_CALLBACK_URL}?${params}`, session.cookies, { allowCrossOriginRedirects: true }).catch(() => {
            throw Object.assign(new Error("微信授权兑换网络异常，请重新获取二维码"), { wxStage: "oauth_callback" });
        });
        const text = response.body.toString("utf8");
        let json = null;
        if (text.trim().startsWith("{")) {
            try {
                json = JSON.parse(text);
            }
            catch {
                json = null;
            }
        }
        const merged = new Map();
        if (!json) {
            for (const [name, value] of cookiesFromHtml(text))
                merged.set(name, value);
        }
        for (const [name, value] of (session.cookies || new Map()))
            merged.set(String(name).toLowerCase(), value);
        const mergedRecord = Object.fromEntries(merged);
        const read = (...keys) => pickString(json, ...keys) || pickString(mergedRecord, ...keys) || "";
        const openid = read("openId", "openid");
        const accessToken = read("accessToken", "access_token", "accesstoken");
        const refreshToken = read("refreshToken", "refresh_token", "refreshtoken");
        const loginType = read("loginType", "login_type", "logintype") || "WX";
        const scope = read("scope");
        const nickname = read("nickName", "nickname", "nick_name");
        const expiresRaw = pickPositiveInt(json, "expireTime", "expires_in", "expiresIn")
            || Number(read("expiretime", "expires_in", "expiresin") || 0);
        const expiresIn = toRelativeSeconds(expiresRaw, Date.now()) || GAMEASSIST_EXPIRES_IN_SECONDS;
        if (response.status < 200 || response.status >= 400 || !openid || !accessToken) {
            let upstreamCode;
            if (json && Number.isInteger(Number(json.code)))
                upstreamCode = Number(json.code);
            throw Object.assign(new Error(response.status >= 400
                ? `微信授权兑换失败（HTTP ${response.status}），请重新获取二维码并在微信内确认`
                : "微信授权兑换未返回凭据，请重新获取二维码并在微信内确认"), {
                wxStage: "oauth_callback", wxCode: response.status, upstreamCode,
            });
        }
        if (scope && !String(scope).includes("snsapi_runtime_pcsdk")) {
            throw Object.assign(new Error("微信授权范围不完整（缺少 snsapi_runtime_pcsdk），请重新获取二维码并在微信内确认"), {
                wxStage: "oauth_callback",
            });
        }
        session.openid = openid;
        session.accesstoken = accessToken;
        session.refreshtoken = refreshToken;
        session.loginType = loginType;
        session.nickname = nickname;
        session.credentialExpiresIn = expiresIn;
        session.credentialExpiresAt = Date.now() + expiresIn * 1000;
        session.provider = "gameassist";
        session.oauthCallbackComplete = true;
    }
    return await exchangeLoginBuffer(session);
}
function attachRotatedCredentials(error, refreshToken, accessToken, lifetime = {}) {
    const credentialError = (error instanceof Error ? error : new Error(String(error)));
    credentialError.refreshtoken = refreshToken;
    credentialError.accesstoken = accessToken;
    credentialError.credentialExpiresAt = Number(lifetime.credentialExpiresAt) || 0;
    credentialError.credentialExpiresIn = Number(lifetime.credentialExpiresIn) || 0;
    credentialError.refreshTokenRotated = lifetime.refreshTokenRotated === true;
    credentialError.tokenRefreshSucceeded = true;
    return credentialError;
}
function credentialResponseError(stage, data) {
    const rawCode = data.code;
    const code = (typeof rawCode === "number" || (typeof rawCode === "string" && /^-?\d+$/.test(rawCode)))
        && Number.isSafeInteger(Number(rawCode)) ? Number(rawCode) : null;
    // Keep only a stage and numeric status. Upstream messages may echo credentials.
    const reason = code === 40188 ? "invalid scope" : "credential response rejected";
    const error = new Error(`WeChat ${stage} failed: code=${code ?? "unknown"} ${reason}`);
    error.wxStage = stage;
    error.wxCode = code;
    return error;
}
function assertRegistration(session) {
    if (session.registration && !session.registration.active())
        throw Object.assign(new Error("微信扫码连接已断开，请刷新二维码后重新扫码"), { wxStage: "qr_registration" });
}
class WxLoginService {
    async createQrSession(channelId) {
        if (resolveProvider(channelId) === "gameassist")
            return await createGameAssistQrSession();
        // Register before issuing the QR. Only this short-lived session owns the state.
        const registration = await registerQrSession();
        try {
            const result = await this.requestQrImage(registration.guid);
            result.session.registration = registration;
            assertRegistration(result.session);
            return result;
        } catch (error) {
            registration.release();
            throw error;
        }
    }
    async requestQrImage(guid) {
        const cookies = new Map();
        const params = new URLSearchParams({
            appid: OAUTH_APP_ID,
            redirect_uri: `${CALLBACK_URL}?login_type=WX`,
            response_type: "code",
            scope: "snsapi_login,snsapi_runtime_pcsdk",
            state: guid,
            fast_login: "1",
            self_redirect: "true"
        });
        const page = await request(`${QR_CONNECT_URL}?${params}`, cookies);
        if (page.status < 200 || page.status >= 300)
            throw new Error(`Unable to create WeChat QR session (HTTP ${page.status})`);
        const uuid = /\/connect\/qrcode\/([^"'>\s]+)/.exec(page.body.toString("utf8"))?.[1];
        if (!uuid)
            throw new Error("Unable to parse the WeChat QR session");
        const qr = await request(`${QR_IMAGE_BASE}${encodeURIComponent(uuid)}`, cookies);
        if (qr.status < 200 || qr.status >= 300)
            throw new Error(`Unable to download WeChat QR image (HTTP ${qr.status})`);
        return { session: { cookies, uuid, guid, provider: "appstore" }, qr: qr.body };
    }
    async poll(session) {
        if (session.oauthCode || session.oauthCallbackComplete)
            return "authorized";
        assertRegistration(session);
        const params = new URLSearchParams({ uuid: String(session.uuid || ""), _: String(Date.now()) });
        const response = await request(`${QR_POLL_URL}?${params}`, session.cookies, {}, 35e3);
        if (response.status < 200 || response.status >= 300)
            throw new Error(`WeChat QR polling failed (HTTP ${response.status})`);
        const body = response.body.toString("utf8");
        const errcode = /wx_errcode\s*=\s*(\d+)/.exec(body)?.[1];
        if (errcode === "408")
            return "waiting";
        if (errcode === "404")
            return "scanned";
        if (errcode === "403")
            return "cancelled";
        if (errcode === "402")
            return "expired";
        if (errcode === "405") {
            const code = /wx_code\s*=\s*["']([^"']+)["']/.exec(body)?.[1];
            if (!code)
                throw new Error("WeChat authorization response did not include a code");
            session.oauthCode = code;
            return "authorized";
        }
        throw new Error("Unrecognized WeChat QR polling response");
    }
    async confirm(session) {
        if (session.provider === "gameassist")
            return await confirmGameAssist(session);
        if (session.loginBuffer && session.openid)
            return { openid: session.openid, loginBuffer: session.loginBuffer };
        if (!session.oauthCallbackComplete) {
            if (session.oauthCallbackAttempted || !/^[a-f0-9]{32}$/.test(session.guid || "")) {
                throw Object.assign(new Error("扫码授权会话已失效，请重新获取二维码"), { wxStage: "oauth_callback" });
            }
            if (!session.oauthCode)
                throw new Error("Waiting for scan authorization");
            // OAuth code is single-use: resume a failed buffer exchange from cookies,
            // never replay an already consumed authorization callback.
            assertRegistration(session);
            session.oauthCallbackAttempted = true;
            const guid = session.guid;
            const params = new URLSearchParams({ login_type: "WX", code: session.oauthCode, state: guid });
            session.oauthCode = void 0;
            // The callback can grant credentials on a redirect. Its landing page
            // is unrelated to the exchange and must not receive these cookies.
            const cookies = new Map([["guid", guid]]);
            const callback = await request(`${CALLBACK_URL}?${params}`, cookies, {
                redirect: "manual",
                headers: {
                    "User-Agent": "YYBAppClient/5.10.8200.6949",
                    "Referer": `${new URL(QR_CONNECT_URL).origin}/`,
                    "Ual-Access-Guid": guid,
                },
            }).catch(() => {
                throw Object.assign(new Error("微信授权兑换网络异常，请重新获取二维码"), { wxStage: "oauth_callback" });
            }).finally(() => session.registration?.release());
            const openid = cookies.get("openid");
            const accessToken = cookies.get("accesstoken");
            if (callback.status < 200 || callback.status >= 400 || !openid || !accessToken) {
                let upstreamCode;
                try {
                    const { code } = JSON.parse(callback.body.toString("utf8"));
                    if (Number.isInteger(code) && Math.abs(code) <= 999999)
                        upstreamCode = code;
                } catch { /* Never include response text or credentials in errors. */ }
                throw Object.assign(new Error(callback.status >= 400
                    ? `微信授权兑换失败（HTTP ${callback.status}），请重新获取二维码并在微信内确认`
                    : "微信授权兑换未返回凭据，请重新获取二维码并在微信内确认"), {
                    wxStage: "oauth_callback", wxCode: callback.status, upstreamCode,
                });
            }
            session.cookies = cookies;
            session.openid = openid;
            session.accesstoken = accessToken;
            session.refreshtoken = session.cookies.get("refreshtoken") || "";
            session.loginType = session.cookies.get("logintype") || "WX";
            session.credentialExpiresIn = positiveSeconds(session.cookies.get("expires_in"));
            session.credentialExpiresAt = Date.now() + session.credentialExpiresIn * 1000;
            session.oauthCallbackComplete = true;
        }
        const openid = session.openid;
        const accessToken = session.accesstoken;
        const refreshToken = session.refreshtoken || "";
        const loginType = session.loginType || "WX";
        const expiresIn = session.credentialExpiresIn;
        const credentialExpiresAt = session.credentialExpiresAt;
        const payload = JSON.stringify({ extInfo: { listS: { unionid: { value: [openid] }, user_id: { value: [openid] }, access_token: { value: [accessToken] } }, listI: { user_type: { value: [0] } } } });
        const timestamp = String(Date.now());
        const nonce = String(node_crypto_1.default.randomInt(1e3, 1e4));
        const signature = node_crypto_1.default.createHash("md5").update(`${payload}${timestamp}${LOGIN_BUFFER_ACCESS_KEY}${nonce}`).digest("hex");
        const response = await request(LOGIN_BUFFER_URL, session.cookies, {
            method: "POST",
            body: payload,
            headers: { "Content-Type": "application/json", "Ual-Access-Businessid": "pc_yyb_auth", "Ual-Access-Timestamp": timestamp, "Ual-Access-Nonce": nonce, "Ual-Access-Signature": signature }
        });
        if (response.status < 200 || response.status >= 300)
            throw new Error(`Unable to obtain WeChat login buffer (HTTP ${response.status})`);
        const data = asRecord(JSON.parse(response.body.toString("utf8")));
        const loginBuffer = data.code === 0 ? pickLoginBuffer(data) : "";
        if (typeof loginBuffer !== "string" || !loginBuffer) {
            throw credentialResponseError("login_buffer", data);
        }
        session.cookies.clear();
        session.openid = openid;
        session.accesstoken = accessToken;
        session.refreshtoken = refreshToken;
        session.loginBuffer = loginBuffer;
        session.loginType = loginType;
        session.credentialExpiresIn = expiresIn;
        session.credentialExpiresAt = credentialExpiresAt;
        session.refreshTokenObservedAt = refreshToken ? Date.now() : 0;
        return { openid, loginBuffer };
    }
    async fetchUserInfo(session) {
        if (!session || !session.openid || !session.accesstoken)
            throw new Error("登录会话未确认，无法获取用户信息");
        const timestamp = String(Date.now());
        const nonce = String(node_crypto_1.default.randomInt(1e3, 1e4));
        // pcyyb_get_user_info 的签名 key 为空串：md5(ts + "" + nonce)
        const signature = node_crypto_1.default.createHash("md5").update(`${timestamp}${nonce}`).digest("hex");
        const response = await request(USER_INFO_URL, session.cookies, {
            headers: {
                "Ual-Access-Access-Token": session.accesstoken,
                "Ual-Access-Login-Type": "2",
                "Ual-Access-Openid": session.openid,
                "Ual-Access-Businessid": "pc_yyb",
                "Ual-Access-Guid": session.guid || "web",
                "Ual-Access-Nonce": nonce,
                "Ual-Access-Requestid": String(node_crypto_1.default.randomInt(1e3, 1e4)),
                "Ual-Access-Signature": signature,
                "Ual-Access-Timestamp": timestamp
            }
        }, 4000);
        if (response.status < 200 || response.status >= 300)
            throw new Error(`Unable to fetch WeChat user info (HTTP ${response.status})`);
        return asRecord(JSON.parse(response.body.toString("utf8")));
    }
    async issueCode(session, appId) {
        if (!session.loginBuffer)
            throw new Error("WeChat login session has not been confirmed");
        return getNativeWxLoginCode(session.loginBuffer, appId);
    }
    async refreshLoginBuffer(session, options = {}) {
        if (!session || !session.openid || !session.refreshtoken)
            throw new Error("缺少刷新凭证（refreshtoken），请重新扫码登录");
        // 字段必须 camelCase（refreshTokenRequest：userInfo/openId/refreshToken/accessToken/loginType），
        // 用 snake_case 服务器解析不到 refreshtoken → code=-109 "RefreshToken empty token"
        const payload = JSON.stringify({ userInfo: { openId: session.openid, refreshToken: session.refreshtoken, accessToken: session.accesstoken || "", loginType: "WX" } });
        const provider = session.provider === "gameassist" ? "gameassist" : "appstore";
        const attempts = provider === "gameassist"
            ? [[SYZS_REFRESH_URL, "syzslogin", ""], [SYZS_CHECK_LOGIN_URL, "syzslogin", ""]]
            : [[REFRESH_TOKEN_URL, "pc_yyb_auth", LOGIN_BUFFER_ACCESS_KEY], [YYB_CHECK_LOGIN_URL, "pc_yyb", ""], [SYZS_CHECK_LOGIN_URL, "syzslogin", ""]];
        let data = null;
        for (const [endpoint, business, key] of attempts) {
            const timestamp = String(Date.now());
            const nonce = String(node_crypto_1.default.randomInt(1e3, 1e4));
            const signature = node_crypto_1.default.createHash("md5").update(`${payload}${timestamp}${key}${nonce}`).digest("hex");
            const response = await request(endpoint, session.cookies, {
                method: "POST",
                body: payload,
                headers: {
                    "Content-Type": "application/json",
                    "Ual-Access-Businessid": business,
                    "Ual-Access-Timestamp": timestamp,
                    "Ual-Access-Nonce": nonce,
                    "Ual-Access-Signature": signature,
                    // 显式携带当前账号凭据，避免依赖仅存在于扫码进程的 Cookie。
                    // 是否缺少授权范围必须按响应判断，不能由 Cookie 有无推断。
                    "Cookie": `openid=${session.openid}; accesstoken=${session.accesstoken || ""}; refreshtoken=${session.refreshtoken}`
                }
            });
            if (response.status < 200 || response.status >= 300)
                throw new Error(`Unable to refresh WeChat token (HTTP ${response.status})`);
            data = asRecord(JSON.parse(response.body.toString("utf8")));
            if (data.code === 0)
                break;
            // -109 只是外层包装，换下一个渠道的 check_login/refresh 再判断。
            if (data.code !== -109)
                break;
        }
        if (!data || data.code !== 0)
            throw credentialResponseError("refresh_token", data || {});
        const info = asRecord(data.user_info || data.userInfo || asRecord(data.data).user_info || asRecord(data.data).userInfo);
        const accessToken = String(info.access_token || info.accessToken || info.accesstoken || "");
        const refreshToken = String(info.refresh_token || info.refreshToken || info.refreshtoken || session.refreshtoken);
        const expiresIn = positiveSeconds(info.expires_in || info.expiresIn);
        const credentialExpiresAt = Date.now() + expiresIn * 1000;
        const refreshTokenRotated = refreshToken !== String(session.refreshtoken || "");
        if (!accessToken)
            throw new Error("WeChat token refresh response missing access_token");
        // refresh token 为滚动凭证：刷新接口成功后旧 token 已失效，后续 loginBuffer 请求即使失败，
        // 调用方也必须持久化这里的新 token，避免下一次使用旧 token 永久陷入 40030。
        session.accesstoken = accessToken;
        session.refreshtoken = refreshToken;
        // Token rotation is already effective upstream. Commit it before starting
        // the independent buffer request, including when that request never returns.
        if (typeof options.onCredentialsRefreshed === "function") {
            await options.onCredentialsRefreshed({
                refreshtoken: refreshToken, accesstoken: accessToken,
                credentialExpiresAt, credentialExpiresIn: expiresIn, refreshTokenRotated,
            });
        }
        if (typeof options.shouldContinue === "function" && !options.shouldContinue())
            throw new Error("微信更新准备已取消");
        // 用新凭证换新 loginBuffer（凭证放 Cookie 头，服务器可能校验）
        const lbPayload = JSON.stringify({ extInfo: { listS: { unionid: { value: [session.openid] }, user_id: { value: [session.openid] }, access_token: { value: [accessToken] } }, listI: { user_type: { value: [0] } } } });
        const ts2 = String(Date.now());
        const nonce2 = String(node_crypto_1.default.randomInt(1e3, 1e4));
        const sig2 = node_crypto_1.default.createHash("md5").update(`${lbPayload}${ts2}${LOGIN_BUFFER_ACCESS_KEY}${nonce2}`).digest("hex");
        try {
            const lbResp = await request(LOGIN_BUFFER_URL, session.cookies, {
                method: "POST",
                body: lbPayload,
                headers: { "Content-Type": "application/json", "Ual-Access-Businessid": "pc_yyb_auth", "Ual-Access-Timestamp": ts2, "Ual-Access-Nonce": nonce2, "Ual-Access-Signature": sig2, "Cookie": `openid=${session.openid}; accesstoken=${accessToken}; refreshtoken=${refreshToken}` }
            });
            if (lbResp.status < 200 || lbResp.status >= 300)
                throw new Error(`Unable to obtain WeChat login buffer (HTTP ${lbResp.status})`);
            const lbData = asRecord(JSON.parse(lbResp.body.toString("utf8")));
            const loginBuffer = lbData.code === 0 ? pickLoginBuffer(lbData) : "";
            if (typeof loginBuffer !== "string" || !loginBuffer) {
                throw credentialResponseError("login_buffer", lbData);
            }
            session.loginBuffer = loginBuffer;
            return {
                loginBuffer,
                refreshtoken: refreshToken,
                accesstoken: accessToken,
                credentialExpiresAt,
                credentialExpiresIn: expiresIn,
                refreshTokenRotated,
            };
        }
        catch (error) {
            const credentialError = attachRotatedCredentials(error, refreshToken, accessToken, {
                credentialExpiresAt,
                credentialExpiresIn: expiresIn,
                refreshTokenRotated,
            });
            credentialError.wxStage = "login_buffer";
            throw credentialError;
        }
    }
    destroy(session) {
        session.registration?.release();
        session.cookies.clear();
        session.oauthCode = void 0;
        session.guid = void 0;
        session.oauthCallbackComplete = false;
        session.oauthCallbackAttempted = false;
        session.openid = void 0;
        session.accesstoken = void 0;
        session.refreshtoken = void 0;
        session.loginBuffer = void 0;
        session.loginType = void 0;
        session.credentialExpiresAt = void 0;
        session.credentialExpiresIn = void 0;
        session.refreshTokenObservedAt = void 0;
    }
}
exports.WxLoginService = WxLoginService;
