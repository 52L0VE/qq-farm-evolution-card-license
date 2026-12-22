'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, randomUUID } = require('node:crypto');
const { getDataFile } = require('../../config/runtime-paths');

const IDENTITY_FILE_NAME = 'wx-device-identity.json';
const HEX_RE = /^[0-9a-f]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function randomHex(length) {
  return randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
}

function generateIdentity() {
  return {
    guid: randomHex(32),
    qimei36: randomHex(36),
    qimeiUuid42: randomHex(42),
    qimeiFingerprint: randomHex(32),
    qimeiH38: randomHex(38),
    appstoreClientId: randomUUID(),
  };
}

function isValidIdentity(value) {
  return !!value && typeof value === 'object'
    && typeof value.guid === 'string' && value.guid.length === 32 && HEX_RE.test(value.guid)
    && typeof value.qimei36 === 'string' && value.qimei36.length === 36 && HEX_RE.test(value.qimei36)
    && typeof value.qimeiUuid42 === 'string' && value.qimeiUuid42.length === 42 && HEX_RE.test(value.qimeiUuid42)
    && typeof value.qimeiFingerprint === 'string' && value.qimeiFingerprint.length === 32 && HEX_RE.test(value.qimeiFingerprint)
    && typeof value.qimeiH38 === 'string' && value.qimeiH38.length === 38 && HEX_RE.test(value.qimeiH38)
    && typeof value.appstoreClientId === 'string' && UUID_RE.test(value.appstoreClientId);
}

let cachedPath = '';
let cachedIdentity = null;

function identityFilePath() {
  return process.env.WX_DEVICE_IDENTITY_FILE
    ? path.resolve(process.env.WX_DEVICE_IDENTITY_FILE)
    : getDataFile(IDENTITY_FILE_NAME);
}

function getDeviceIdentity() {
  const file = identityFilePath();
  if (cachedIdentity && cachedPath === file) return cachedIdentity;
  let identity = null;
  try {
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (isValidIdentity(parsed)) identity = parsed;
    }
  } catch {
    identity = null;
  }
  if (!identity) {
    identity = generateIdentity();
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      fs.writeFileSync(file, `${JSON.stringify(identity, null, 2)}\n`, { mode: 0o600 });
    } catch { /* Keep the in-memory identity for this process. */ }
  }
  cachedPath = file;
  cachedIdentity = identity;
  return identity;
}

function resetDeviceIdentityCache() {
  cachedPath = '';
  cachedIdentity = null;
}

function getDeviceGuid() {
  return getDeviceIdentity().guid;
}

function getAppstoreDeviceCookies() {
  const identity = getDeviceIdentity();
  return {
    'yybClient-id': identity.appstoreClientId,
    'guid': identity.guid,
    'qimei36': identity.qimei36,
    '_qimei_uuid42': identity.qimeiUuid42,
    '_qimei_fingerprint': identity.qimeiFingerprint,
    '_qimei_q36': '',
    '_qimei_h38': identity.qimeiH38,
    'pkgname': '',
    'from_channel': '',
    'appid': 'wxd44977328b36e647',
    'login_from': 'platform_login',
    'login_method': 'fast_login',
    'channel': '2700200113',
    'wx_sdk_version': '1.0.0.0',
    'androws_version': '5.10.8100.6910',
    'logintype': '',
    'openid': '',
    'refreshtoken': '',
    'nickname': '',
    'head_img_url': '',
    'scope': '',
  };
}

module.exports = {
  IDENTITY_FILE_NAME,
  getDeviceIdentity,
  getDeviceGuid,
  getAppstoreDeviceCookies,
  resetDeviceIdentityCache,
};
