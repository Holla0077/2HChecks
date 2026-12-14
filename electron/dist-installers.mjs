import { Arch, Platform, build } from "electron-builder";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const configuration = require("../electron-builder.cjs");

const ownerEdition = process.argv.includes("--owner");
const distribution = ownerEdition ? {
  ...configuration,
  files: [...configuration.files, "catalog.cjs"],
  directories: { app: "dist/owner-desktop-app", output: "dist/owner-installers" },
  win: { ...configuration.win, artifactName: "CHEQBUK-Owner-Setup-${version}-${arch}.${ext}" },
} : configuration;

for (const name of ["x64", "arm64"]) {
  await build({
    targets: Platform.WINDOWS.createTarget(["nsis"], Arch[name]),
    config: { ...distribution, win: { ...distribution.win, target: [{ target: "nsis", arch: [name] }] } },
  });
}

