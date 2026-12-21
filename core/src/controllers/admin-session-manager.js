const crypto = require('node:crypto');
const fs = require('node:fs');
const { getDataFile } = require('../config/runtime-paths');

const SESSIONS_FILE = getDataFile('admin-sessions.json');
// Keep short-lived administrative checks out of the persistent device limit.
const MAX_SESSIONS = 20;
const MAX_TEMPORARY = 8;
const TEMPORARY_LIFETIME = 10 * 60 * 1000;

function createAdminSessionManager({ logger, getIo }) {
  const temporary = new Map();
  const adminSessions = new Map();

  function persistSessions() {
    const file = SESSIONS_FILE + '.' + crypto.randomUUID() + '.tmp';
    try {
      const list = [...adminSessions.entries()]
        .filter(([token]) => !temporary.has(token))
        .map(([token, user]) => ({ token, user }));
      fs.writeFileSync(file, JSON.stringify(list), { flag: 'wx', mode: 0o600 });
      fs.renameSync(file, SESSIONS_FILE);
    } catch (err) {
      try { fs.unlinkSync(file); } catch { /* No temporary file. */ }
      logger.warn('会话持久化写入失败', { error: err.message });
    }
  }

  try {
    const raw = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
    for (const item of (Array.isArray(raw) ? raw : []).slice(-MAX_SESSIONS)) {
      if (item?.token && item.user) {
        adminSessions.set(item.token, item.user);
      }
    }
    if (adminSessions.size > 0) {
      logger.info(`已恢复 ${adminSessions.size} 个持久化会话`);
    }
  } catch { }

  function generateAdminToken() {
    return crypto.randomBytes(24).toString('hex');
  }

  function sendUnauthorized(res) {
    return res.status(401).json({
      ok: false,
      error: 'Unauthorized',
      code: 'ADMIN_SESSION_INVALID',
    });
  }

  function logAdminSessionRejected(reason, username) {
    logger.warn('admin session rejected', {
      reason,
      username,
    });
  }

  function logAdminSessionEvent(event, reason, username) {
    logger.info(event, {
      reason,
      username,
    });
  }

  function createAdminSession(user, { temporarySession = false } = {}) {
    const token = generateAdminToken();
    if (temporarySession) {
      if (temporary.size >= MAX_TEMPORARY)
        invalidateAdminSessionAndDisconnect(temporary.keys().next().value);
      const timer = setTimeout(() => invalidateAdminSessionAndDisconnect(token), TEMPORARY_LIFETIME);
      timer.unref?.();
      temporary.set(token, timer);
      adminSessions.set(token, user);
      return token;
    }
    if (adminSessions.size - temporary.size >= MAX_SESSIONS) {
      const oldest = [...adminSessions.keys()].find(key => !temporary.has(key));
      adminSessions.delete(oldest);
      disconnectAdminTokenSockets(oldest);
    }
    adminSessions.set(token, user);
    persistSessions();
    return token;
  }

  function invalidateAdminSession(token) {
    if (!adminSessions.delete(token)) return;
    if (temporary.has(token)) {
      clearTimeout(temporary.get(token));
      temporary.delete(token);
    } else {
      persistSessions();
    }
  }

  function disconnectAdminTokenSockets(token) {
    const io = typeof getIo === 'function' ? getIo() : null;
    if (!io) return;
    for (const socket of io.sockets.sockets.values()) {
      String(socket.data.adminToken || '') === String(token)
        && socket.disconnect(true);
    }
  }

  function invalidateAdminSessionAndDisconnect(token) {
    invalidateAdminSession(token);
    disconnectAdminTokenSockets(token);
  }

  function invalidateAdminSessions(predicate) {
    for (const [token, session] of adminSessions.entries()) {
      if (predicate(session, token))
        invalidateAdminSessionAndDisconnect(token);
    }
  }

  function updateAdminSessions(predicate, updateSession) {
    let changed = false;
    for (const [token, session] of adminSessions.entries()) {
      if (predicate(session, token)) {
        updateSession(session, token);
        adminSessions.set(token, session);
        changed = true;
      }
    }
    if (changed) persistSessions();
  }

  function getAdminSessionRejection(currentUser) {
    if (
      !currentUser
      || currentUser.role === 'admin'
      || currentUser.role === 'super_admin'
      || !currentUser.card
    ) {
      return null;
    }
    if (currentUser.card.enabled === false) {
      return {
        reason: 'banned',
        error: '账号已被封禁，请联系管理员',
      };
    }
    if (
      currentUser.card.expiresAt
      && currentUser.card.expiresAt < Date.now()
    ) {
      return {
        reason: 'expired',
        error: '账号已过期，请续费后重新登录',
      };
    }
    return null;
  }

  function requireAdminToken(req, res, next) {
    const token = req.headers['x-admin-token'];
    if (!token || !hasToken(token))
      return sendUnauthorized(res);
    req.adminToken = token;
    req.currentUser = adminSessions.get(token);
    const rejection = getAdminSessionRejection(req.currentUser);
    if (rejection) {
      logAdminSessionRejected(rejection.reason, req.currentUser.username);
      invalidateAdminSession(token);
      return res.status(403).json({
        ok: false,
        error: rejection.error,
      });
    }
    // Persist recent-use order on the next change, not on every status poll.
    adminSessions.delete(token);
    adminSessions.set(token, req.currentUser);
    next();
  }

  function cleanupInvalidAdminSessions() {
    const now = Date.now();
    const expiredSessions = [];
    for (const [token, session] of adminSessions.entries()) {
      if (session.role === 'admin' || session.role === 'super_admin')
        continue;
      if (session.card && session.card.enabled === false) {
        logAdminSessionEvent(
          'admin session cleanup queued',
          'banned',
          session.username,
        );
        expiredSessions.push({
          token,
          username: session.username,
          reason: 'banned',
        });
        continue;
      }
      if (
        session.card
        && session.card.expiresAt
        && session.card.expiresAt < now
      ) {
        logAdminSessionEvent(
          'admin session cleanup queued',
          'expired',
          session.username,
        );
        expiredSessions.push({
          token,
          username: session.username,
          reason: 'expired',
        });
      }
    }
    for (const { token, username, reason } of expiredSessions) {
      invalidateAdminSessionAndDisconnect(token);
      logAdminSessionEvent('admin session force logout', reason, username);
    }
  }

  function hasToken(token) {
    return adminSessions.has(token);
  }

  function getSession(token) {
    return hasToken(token) ? adminSessions.get(token) : null;
  }

  return {
    cleanupInvalidAdminSessions,
    createAdminSession,
    getSession,
    hasToken,
    invalidateAdminSessionAndDisconnect,
    invalidateAdminSessions,
    requireAdminToken,
    updateAdminSessions,
  };
}

module.exports = {
  createAdminSessionManager,
};
