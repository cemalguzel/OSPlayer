const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function credentials(env = process.env) {
  if (env.APPLE_KEYCHAIN_PROFILE) return { keychainProfile: env.APPLE_KEYCHAIN_PROFILE };
  const keys = ['APPLE_ID', 'APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_TEAM_ID'];
  const missing = keys.filter(key => !env[key]);
  if (missing.length) throw Error('Apple noter onayı için güvenli ayarlarda eksik alanlar: ' + missing.join(', '));
  return { appleId: env.APPLE_ID, appleIdPassword: env.APPLE_APP_SPECIFIC_PASSWORD, teamId: env.APPLE_TEAM_ID };
}

async function afterSign(context) {
  if (process.platform !== 'darwin') throw Error('Apple imza ve noter onayı macOS gerektirir.');
  const auth = credentials();
  const app = path.join(context.appOutDir, context.packager.appInfo.productFilename + '.app');
  execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
  // Boş kimlik veya geçici imza ile noter servisine başvurma.
  const { spawnSync } = require('node:child_process');
  const result = spawnSync('codesign', ['--display', '--verbose=4', app], { encoding: 'utf8' });
  if (result.status !== 0 || !/Authority=Developer ID Application:/.test(result.stderr) || !/TeamIdentifier=(?!not set)\S+/.test(result.stderr)) {
    throw Error('Uygulama geçerli bir Developer ID Application kimliğiyle imzalanmalı.');
  }
  await require('@electron/notarize').notarize({ tool: 'notarytool', appPath: app, ...auth });
  execFileSync('xcrun', ['stapler', 'validate', app], { stdio: 'inherit' });
  execFileSync('spctl', ['--assess', '--type', 'execute', '--verbose=4', app], { stdio: 'inherit' });
}

module.exports = afterSign;
module.exports.credentials = credentials;

if (require.main === module) {
  try {
    if (process.platform !== 'darwin') throw Error('Yayın doğrulaması macOS gerektirir.');
    if (process.argv.includes('--preflight')) {
      credentials();
      if (!process.env.CSC_LINK && process.env.CSC_IDENTITY_AUTO_DISCOVERY === 'false') throw Error('Geliştirici imzası kapalı.');
      if (process.env.CI && !process.env.CSC_LINK) throw Error('Güvenli ayarlarda MACOS_CSC_LINK sertifikası eksik.');
    } else if (process.argv.includes('--verify-release')) {
      const release = path.resolve(__dirname, '../release');
      const apps = fs.readdirSync(release).filter(name => name.startsWith('mac')).map(name => path.join(release, name, 'OS Player.app')).filter(fs.existsSync);
      if (!apps.length) throw Error('Doğrulanacak uygulama bulunamadı.');
      for (const app of apps) {
        execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
        execFileSync('xcrun', ['stapler', 'validate', app], { stdio: 'inherit' });
        execFileSync('spctl', ['--assess', '--type', 'execute', '--verbose=4', app], { stdio: 'inherit' });
      }
    } else throw Error('Yayın doğrulama işlemi belirtilmeli.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
