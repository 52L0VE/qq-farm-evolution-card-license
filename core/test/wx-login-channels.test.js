'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wx-login-channels-'));
process.env.FARM_DATA_DIR = dataDir;
test.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

const { listChannels, defaultChannel, isChannelAvailable } = require('../src/services/wx-login/multi-channel-service');
const adapter = require('../src/services/wx-login-adapter');

test('微信扫码渠道注册表保留完整选项并标注不可用渠道', () => {
  const channels = listChannels();
  assert.deepEqual(channels.map(item => item.id), ['pcmgr', 'appstore', 'appstore2', 'gameassist', 'ldplayer', 'qbbrowser']);
  assert.equal(defaultChannel(), 'pcmgr');
  for (const id of ['appstore', 'appstore2', 'gameassist', 'ldplayer', 'pcmgr'])
    assert.equal(isChannelAvailable(id), true, id);
  for (const id of ['qbbrowser'])
    assert.equal(isChannelAvailable(id), false, id);
  assert.equal(channels.find(item => item.id === 'ldplayer').can_refresh, false);
  assert.equal(channels.find(item => item.id === 'gameassist').label, '腾讯手游助手');
});

test('扫码适配层暴露渠道列表并拒绝失效渠道取码', async () => {
  const channels = adapter.listWxLoginChannels();
  assert.equal(channels.length, 6);
  assert.equal(adapter.isWxLoginChannelAvailable('ldplayer'), true);
  assert.equal(adapter.isWxLoginChannelAvailable('pcmgr'), true);
  assert.equal(adapter.isWxLoginChannelAvailable('qbbrowser'), false);
  const rejected = await adapter.getQRCode('fixture-owner', 'qbbrowser');
  assert.equal(rejected.Success, false);
  assert.match(rejected.Message, /不可用/);
});
