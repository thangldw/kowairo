// Packages app/ for macOS (arm64 and x64), or for Windows and Linux x64 with PLATFORM=win32 or linux. Signs with hardened runtime and notarises only when
// APPLE_SIGN_IDENTITY (and APPLE_ID, APPLE_TEAM_ID, APPLE_APP_PASSWORD for notarisation) are set.
const path = require('path');
const { packager } = require('@electron/packager');
const version = require('./app/package.json').version;
const env = process.env;
const platform = env.PLATFORM || 'darwin';
const opts = {
  dir: path.join(__dirname, 'app'), name: 'Kowairo', platform, arch: platform === 'darwin' ? ['arm64', 'x64'] : 'x64',
  out: path.join(__dirname, 'out'), overwrite: true, prune: false,
  appVersion: version.split('-')[0], buildVersion: version,
  appBundleId: 'io.github.thangldw.kowairo', appCategoryType: 'public.app-category.education',
  extendInfo: path.join(__dirname, 'Info.extra.plist'), icon: path.join(__dirname, 'Kowairo'),
};
if (platform === 'darwin' && env.APPLE_SIGN_IDENTITY) {
  opts.osxSign = { identity: env.APPLE_SIGN_IDENTITY, optionsForFile: () => ({ hardenedRuntime: true, entitlements: path.join(__dirname, 'entitlements.plist') }) };
  if (env.APPLE_ID) opts.osxNotarize = { appleId: env.APPLE_ID, appleIdPassword: env.APPLE_APP_PASSWORD, teamId: env.APPLE_TEAM_ID };
}
packager(opts).then((dirs) => console.log(dirs.join('\n'), opts.osxSign ? '(signed)' : '(unsigned)')).catch((e) => { console.error(e); process.exit(1); });
