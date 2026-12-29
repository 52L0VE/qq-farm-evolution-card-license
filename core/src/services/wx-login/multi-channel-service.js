'use strict';

/**
 * 微信扫码服务包装层。
 *
 * 底层实现来自隔壁项目 qq-farm-bot-404 的完整多渠道扫码栈（应用宝 / 应用宝2 /
 * 腾讯手游助手 / 雷电模拟器 / QQ 浏览器 / 腾讯电脑管家）。这里只做旧版
 * wx-login-adapter 接口字段（refreshtoken/accesstoken/credentialExpires*）
 * 与渠道凭据快照之间的兼容转换，业务逻辑全部在 upstream-service.js 中。
 */
const upstream = require('./upstream-service');
const registry = require('./channels/registry');
const { hasDeviceIdentity } = require('./channels/device-identity');

const DEFAULT_EXPIRES_IN_SECONDS = 7200;

function providerOf(source, fallback = 'appstore') {
    const value = String(
        source?.provider
        || source?.wxProvider
        || source?.channel
        || source?.wxChannel
        || fallback
    ).trim().toLowerCase();
    const channel = registry.getChannel(value);
    return value || channel.id || fallback;
}

function positiveSeconds(value, fallback = DEFAULT_EXPIRES_IN_SECONDS) {
    const parsed = Number.parseInt(String(value ?? ''), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function mapCredential(credential, fallback = {}) {
    const source = credential && typeof credential === 'object' ? credential : {};
    const provider = providerOf(source, providerOf(fallback));
    const expiresIn = positiveSeconds(source.expiresIn ?? fallback.expiresIn);
    const expiresAt = Number(source.expiresAt ?? fallback.expiresAt) || Date.now() + expiresIn * 1000;
    return {
        openid: String(source.openid ?? fallback.openid ?? '').trim(),
        loginBuffer: String(source.loginBuffer ?? fallback.loginBuffer ?? '').trim(),
        refreshToken: String(source.refreshToken ?? fallback.refreshToken ?? '').trim(),
        accessToken: String(source.accessToken ?? fallback.accessToken ?? '').trim(),
        loginType: String(source.loginType ?? fallback.loginType ?? 'WX').trim() || 'WX',
        expiresAt,
        expiresIn,
        observedAt: Number(source.observedAt ?? fallback.observedAt) || Date.now(),
        provider,
        hostAppId: String(source.hostAppId ?? fallback.hostAppId ?? '').trim() || undefined,
        providerData: source.providerData ?? fallback.providerData,
        nickname: String(source.nickname ?? fallback.nickname ?? '').trim(),
        unionid: String(source.unionid ?? fallback.unionid ?? '').trim(),
    };
}

function legacyCredentialFields(credential, previous = {}) {
    const mapped = mapCredential(credential, previous);
    const rotated = mapped.refreshToken !== String(previous.refreshToken || '')
        || mapped.accessToken !== String(previous.accessToken || '');
    return {
        ...mapped,
        refreshtoken: mapped.refreshToken,
        accesstoken: mapped.accessToken,
        refreshToken: mapped.refreshToken,
        accessToken: mapped.accessToken,
        credentialExpiresAt: mapped.expiresAt,
        credentialExpiresIn: mapped.expiresIn,
        refreshTokenObservedAt: mapped.observedAt,
        refreshTokenRotated: rotated,
        rotated,
    };
}

function decorateChannelError(error) {
    const wrapped = error instanceof Error ? error : new Error(String(error));
    const message = String(wrapped.message || '');
    let stage = wrapped.wxStage;
    if (!stage) {
        if (/微信授权回调|oauth_callback/i.test(message)) stage = 'oauth_callback';
        else if (/换取登录票据|login_buffer/i.test(message)) stage = 'login_buffer';
        else if (/刷新登录凭据|刷新授权|refresh_token|不支持自动连回|不支持刷新/i.test(message)) stage = 'refresh_token';
        else if (/扫码会话激活|guid_register|扫码连接已断开/i.test(message)) stage = 'qr_registration';
    }
    if (stage) wrapped.wxStage = stage;
    const httpStatus = Number(/(?:HTTP\s+|http\s+)(\d{3})/i.exec(message)?.[1]) || null;
    const codeMatch = /（代码\s*(-?\d+)）/.exec(message);
    const biz = Number(codeMatch?.[1]);
    const hasBiz = Boolean(codeMatch);
    if (httpStatus) wrapped.httpStatus = httpStatus;
    if (hasBiz) {
        if (Number.isInteger(biz)) wrapped.upstreamCode = biz;
        if (stage === 'oauth_callback') wrapped.wxCode = httpStatus || biz;
        else wrapped.wxCode = biz;
    }
    else if (httpStatus) wrapped.wxCode = httpStatus;
    return wrapped;
}

function mapRefreshError(error, previous, provider) {
    const wrapped = error instanceof Error ? error : new Error(String(error));
    const rotated = wrapped.rotatedCredential || null;
    const base = rotated ? legacyCredentialFields(rotated, previous) : null;
    if (base) {
        wrapped.refreshtoken = base.refreshToken;
        wrapped.accesstoken = base.accessToken;
        wrapped.credentialExpiresAt = base.expiresAt;
        wrapped.credentialExpiresIn = base.expiresIn;
        wrapped.refreshTokenObservedAt = base.observedAt;
        wrapped.refreshTokenRotated = base.rotated;
        wrapped.provider = base.provider || provider;
        wrapped.hostAppId = base.hostAppId;
        wrapped.providerData = base.providerData;
    }
    const message = String(wrapped.message || '');
    const stage = base ? 'login_buffer' : 'refresh_token';
    wrapped.wxStage = stage;
    wrapped.tokenRefreshSucceeded = Boolean(base);
    const httpMatch = /\bHTTP\s+(\d{3})\b/i.exec(message);
    if (httpMatch) wrapped.httpStatus = Number(httpMatch[1]);
    const codeMatch = /（代码\s*(-?\d+)）/.exec(message);
    const code = codeMatch ? Number(codeMatch[1]) : null;
    wrapped.wxCode = code;
    if (code !== null) {
        const reason = code === 40188 ? 'invalid scope' : 'credential response rejected';
        wrapped.message = `WeChat ${stage} failed: code=${code} ${reason}`;
    }
    return wrapped;
}

class WxLoginService {
    constructor(resolveChannel) {
        this._upstream = new upstream.WxLoginService(resolveChannel);
    }

    async createQrSession(channelId) {
        try {
            return await this._upstream.createQrSession(channelId);
        }
        catch (error) {
            throw decorateChannelError(error);
        }
    }

    async poll(session) {
        try {
            return await this._upstream.poll(session);
        }
        catch (error) {
            throw decorateChannelError(error);
        }
    }

    async confirm(session) {
        let result;
        try {
            result = await this._upstream.confirm(session);
        }
        catch (error) {
            throw decorateChannelError(error);
        }
        const credential = mapCredential(result.credential || result, {
            openid: result.openid,
            loginBuffer: result.loginBuffer,
            provider: session.channel,
        });
        session.provider = credential.provider;
        session.wxProvider = credential.provider;
        session.nickname = credential.nickname || session.nickname || '';
        session.unionid = credential.unionid || session.unionid || '';
        session.refreshToken = credential.refreshToken;
        session.accessToken = credential.accessToken;
        session.loginType = credential.loginType;
        session.expiresAt = credential.expiresAt;
        session.expiresIn = credential.expiresIn;
        session.observedAt = credential.observedAt;
        session.hostAppId = credential.hostAppId || '';
        session.providerData = credential.providerData;
        // Legacy adapter field names.
        session.refreshtoken = credential.refreshToken;
        session.accesstoken = credential.accessToken;
        session.credentialExpiresAt = credential.expiresAt;
        session.credentialExpiresIn = credential.expiresIn;
        session.refreshTokenObservedAt = credential.observedAt;
        return {
            openid: credential.openid,
            loginBuffer: credential.loginBuffer,
            credential,
        };
    }

    async fetchUserInfo(session) {
        return {
            nick_name: String(session?.nickname || ''),
            head_img_url: String(session?.avatar || ''),
        };
    }

    async issueCode(session, appId, options = {}) {
        const provider = providerOf(session || {}, options.provider);
        const target = {
            ...(session && typeof session === 'object' ? session : {}),
            provider,
            loginBuffer: String(session?.loginBuffer || ''),
        };
        return this._upstream.issueCode(target, appId, options);
    }

    async refreshLoginBuffer(session, options = {}) {
        const provider = providerOf(session || {}, options.provider);
        const previous = {
            openid: String(session?.openid || ''),
            loginBuffer: String(session?.loginBuffer || ''),
            refreshToken: String(session?.refreshToken || session?.refreshtoken || ''),
            accessToken: String(session?.accessToken || session?.accesstoken || ''),
            loginType: String(session?.loginType || 'WX'),
            expiresAt: Number(session?.expiresAt || session?.credentialExpiresAt) || 0,
            expiresIn: Number(session?.expiresIn || session?.credentialExpiresIn) || DEFAULT_EXPIRES_IN_SECONDS,
            observedAt: Number(session?.observedAt || session?.refreshTokenObservedAt) || 0,
            provider,
            hostAppId: String(session?.hostAppId || ''),
            providerData: session?.providerData,
        };
        const snapshot = {
            ...previous,
            provider,
        };
        try {
            const result = await this._upstream.refreshLoginBuffer(snapshot, {
                shouldContinue: options.shouldContinue,
                now: options.now,
                timeoutMs: options.timeoutMs,
                onCredentialsRefreshed: typeof options.onCredentialsRefreshed === 'function'
                    ? async (checkpoint) => {
                        await options.onCredentialsRefreshed(legacyCredentialFields(checkpoint, snapshot));
                        if (typeof options.shouldContinue === 'function' && !options.shouldContinue())
                            throw new Error('微信凭证刷新已取消');
                    }
                    : undefined,
            });
            return legacyCredentialFields(result, snapshot);
        }
        catch (error) {
            throw mapRefreshError(error, snapshot, provider);
        }
    }

    async refreshOAuthToken(session, options = {}) {
        const provider = providerOf(session || {}, options.provider);
        const previous = {
            openid: String(session?.openid || ''),
            loginBuffer: String(session?.loginBuffer || ''),
            refreshToken: String(session?.refreshToken || session?.refreshtoken || ''),
            accessToken: String(session?.accessToken || session?.accesstoken || ''),
            loginType: String(session?.loginType || 'WX'),
            expiresAt: Number(session?.expiresAt || session?.credentialExpiresAt) || 0,
            expiresIn: Number(session?.expiresIn || session?.credentialExpiresIn) || DEFAULT_EXPIRES_IN_SECONDS,
            observedAt: Number(session?.observedAt || session?.refreshTokenObservedAt) || 0,
            provider,
            hostAppId: String(session?.hostAppId || ''),
            providerData: session?.providerData,
        };
        try {
            const result = await this._upstream.refreshOAuthToken(previous, {
                shouldContinue: options.shouldContinue,
                now: options.now,
                timeoutMs: options.timeoutMs,
                onCredentialsRefreshed: typeof options.onCredentialsRefreshed === 'function'
                    ? async (checkpoint) => {
                        await options.onCredentialsRefreshed(legacyCredentialFields(checkpoint, previous));
                        if (typeof options.shouldContinue === 'function' && !options.shouldContinue())
                            throw new Error('微信凭证刷新已取消');
                    }
                    : undefined,
            });
            return legacyCredentialFields(result, previous);
        }
        catch (error) {
            throw mapRefreshError(error, previous, provider);
        }
    }

    destroy(session) {
        return this._upstream.destroy(session);
    }
}

function getWxCredentialSnapshot(session) {
    const credential = mapCredential({
        openid: session?.openid,
        loginBuffer: session?.loginBuffer,
        refreshToken: session?.refreshToken || session?.refreshtoken,
        accessToken: session?.accessToken || session?.accesstoken,
        loginType: session?.loginType,
        expiresAt: session?.expiresAt || session?.credentialExpiresAt,
        expiresIn: session?.expiresIn || session?.credentialExpiresIn,
        observedAt: session?.observedAt || session?.refreshTokenObservedAt,
        provider: session?.provider || session?.channel,
        hostAppId: session?.hostAppId,
        providerData: session?.providerData,
        nickname: session?.nickname,
        unionid: session?.unionid,
    });
    if (!credential.openid || !credential.loginBuffer) {
        throw new Error('WeChat login credential is incomplete');
    }
    return credential;
}

module.exports = {
    WxLoginService,
    WxCredentialRefreshError: upstream.WxCredentialRefreshError,
    ChannelExchangeError: upstream.ChannelExchangeError,
    describeChannelError: upstream.describeChannelError,
    getWxCredentialSnapshot,
    getChannel: registry.getChannel,
    listChannels: registry.listChannels,
    isChannelAvailable: registry.isChannelAvailable,
    defaultChannel: registry.defaultChannel,
    hasDeviceIdentity,
};
