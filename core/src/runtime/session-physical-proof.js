'use strict';
const fs = require('node:fs');
const { accountsAt } = require('./session-update');
const { connectSession } = require('./session-registry');
const { processIsLive } = require('./session-records');
function tcpSockets(pid) {
    const owned = new Set(fs.readdirSync(`/proc/${pid}/fd`).flatMap(fd => {
        try { const m = fs.readlinkSync(`/proc/${pid}/fd/${fd}`).match(/^socket:\[(\d+)\]$/); return m ? [m[1]] : []; } catch { return []; }
    }));
    const sockets = [];
    for (const family of ['tcp', 'tcp6']) for (const line of fs.readFileSync(`/proc/net/${family}`, 'utf8').split('\n').slice(1)) {
        const fields = line.trim().split(/\s+/);
        if (fields.length > 9 && fields[3] === '01' && owned.has(fields[9]) && Number.parseInt(fields[2].split(':').at(-1), 16) === 443) sockets.push(fields[9]);
    }
    return sockets.sort();
}
async function capture(dataDir) {
    const hosts = [];
    for (const account of accountsAt(dataDir).filter(a => a.autoLogin !== false)) {
        const session = await connectSession(dataDir, account);
        if (session.state === 'absent' || (session.state === 'stale'
            && !processIsLive(session.descriptor?.pid, session.descriptor?.starttime))) continue;
        if (session.state !== 'present') throw new Error('physical_session_unproven');
        try {
            const { facts } = await session.client.call('status', {}, 10000);
            if (facts.game.connected !== true) continue;
            const sockets = tcpSockets(facts.host.pid);
            if (!sockets.length) throw new Error('physical_socket_unproven');
            hosts.push({ accountId: String(account.id), hostId: facts.host.hostId, pid: facts.host.pid, starttime: facts.host.starttime,
                socketInode: session.descriptor.socketInode, sockets, connectionEpoch: facts.game.connectionEpoch, loginEpoch: facts.game.loginEpoch,
                firstLoginReadyAt: facts.game.firstLoginReadyAt, loginReadyAt: facts.game.loginReadyAt });
        } finally { session.client.close(); }
    }
    return hosts.sort((a, b) => a.accountId.localeCompare(b.accountId));
}
/** The session host shares its process with the business runtime, which may
 * open short-lived HTTPS sockets (telemetry, license, avatars) besides the
 * long-lived game TCP connection. Requiring the exact socket list makes an
 * update hang whenever such a transient socket appears or disappears around
 * the restart. Require the same host/auth state plus at least one physical TCP
 * socket that existed before the restart and still exists afterwards; a
 * reconnected game connection gets a new inode and fails this check. */
function samePhysicalCapture(before, after) {
    if (!Array.isArray(before) || !Array.isArray(after) || before.length !== after.length) return false;
    const currentById = new Map(after.map(item => [String(item.accountId), item]));
    return before.every(item => {
        const current = currentById.get(String(item.accountId));
        if (!current) return false;
        return ['hostId', 'pid', 'starttime', 'socketInode', 'connectionEpoch', 'loginEpoch',
            'firstLoginReadyAt', 'loginReadyAt'].every(key => item[key] === current[key])
            && Array.isArray(item.sockets) && Array.isArray(current.sockets)
            && item.sockets.some(socket => current.sockets.includes(socket));
    });
}
async function verify(dataDir, before) {
    try { return samePhysicalCapture(before, await capture(dataDir)); }
    catch { return false; }
}
module.exports = { capture, verify, samePhysicalCapture, tcpSockets };
