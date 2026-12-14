module.exports = {
  appId: 'com.2hchecks.desktop', productName: 'CHEQBUK',
  directories: { app: 'dist/desktop-app', output: 'release' },
  files: ['main.cjs', 'license.cjs', 'order-protection.cjs', 'catalog-preload.cjs', 'update-check.cjs', 'support-client.cjs', 'online-account.cjs', 'terms.cjs', 'plans.cjs', 'license-public.pem', 'package.json', 'renderer/**/*', 'README.md'],
  asar: true,
  npmRebuild: false,
  win: { target: [{ target: 'nsis', arch: ['x64', 'arm64'] }], icon: 'artifacts/check-designer/public/brand/cheqbuk-app-icon.png',
    artifactName: 'CHEQBUK-Setup-${version}-${arch}.${ext}' },
  nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true, createStartMenuShortcut: true, shortcutName: 'CHEQBUK',
    deleteAppDataOnUninstall: false },
};
