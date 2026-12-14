module.exports = {
  appId: 'com.2hchecks.desktop', productName: 'GANYA',
  directories: { app: 'dist/desktop-app', output: 'release' },
  files: ['main.cjs', 'license.cjs', 'catalog.cjs', 'order-protection.cjs', 'catalog-preload.cjs', 'update-check.cjs', 'terms.cjs', 'plans.cjs', 'license-public.pem', 'package.json', 'renderer/**/*', 'README.md'],
  asar: true,
  npmRebuild: false,
  win: { target: [{ target: 'nsis', arch: ['x64', 'arm64'] }], icon: 'artifacts/check-designer/public/icon-512.png',
    artifactName: 'GANYA-Setup-${version}-${arch}.${ext}' },
  nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true, createStartMenuShortcut: true, shortcutName: 'GANYA',
    deleteAppDataOnUninstall: false },
};
