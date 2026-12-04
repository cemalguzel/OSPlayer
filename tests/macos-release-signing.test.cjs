const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const hook = require('../scripts/notarize-macos.cjs');

test('Eksik Apple bilgileriyle yayın onayı atlanamaz; hata sır içermez', () => {
  assert.throws(() => hook.credentials({ APPLE_ID: 'ornek' }), /APPLE_APP_SPECIFIC_PASSWORD, APPLE_TEAM_ID/);
  assert.deepEqual(hook.credentials({ APPLE_KEYCHAIN_PROFILE: 'yerel-profil' }), { keychainProfile: 'yerel-profil' });
});

function load(signature, rejectNotary = false) {
  const calls = [];
  const module = { exports: {} };
  const fakeRequire = name => {
    if (name === 'node:child_process') return {
      execFileSync: (cmd, args) => { calls.push([cmd, ...args]); },
      spawnSync: () => ({ status: 0, stderr: signature }),
    };
    if (name === '@electron/notarize') return { notarize: async options => {
      calls.push(['noter', options.tool]);
      if (rejectNotary) throw Error('Apple reddetti');
    } };
    return require(name);
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../scripts/notarize-macos.cjs'), 'utf8'), {
    require: fakeRequire, module, process: { platform: 'darwin', env: { APPLE_KEYCHAIN_PROFILE: 'yerel-profil' } },
  });
  return { run: () => module.exports({ appOutDir: '/paket', packager: { appInfo: { productFilename: 'OS Player' } } }), calls };
}

test('Geçici imza noter başvurusu yapmadan reddedilir', async () => {
  const fake = load('Signature=adhoc\nTeamIdentifier=not set');
  await assert.rejects(fake.run(), /Developer ID/);
  assert.equal(fake.calls.some(c => c[0] === 'noter'), false);
});

test('Apple reddi yayını durdurur; başarılı onay sonrası bilet ve Gatekeeper doğrulanır', async () => {
  const signature = 'Authority=Developer ID Application: Örnek\nTeamIdentifier=TESTTEAM';
  const failed = load(signature, true);
  await assert.rejects(failed.run(), /Apple reddetti/);
  assert.equal(failed.calls.some(c => c[0] === 'spctl'), false);
  const ok = load(signature);
  await ok.run();
  assert.deepEqual(ok.calls.map(c => c[0]), ['codesign', 'noter', 'xcrun', 'spctl']);
});
