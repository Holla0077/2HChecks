import { Arch, Platform, build } from "electron-builder";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const configuration = require("../electron-builder.cjs");

for (const name of ["x64", "arm64"]) {
  await build({
    targets: Platform.WINDOWS.createTarget(["nsis"], Arch[name]),
    config: { ...configuration, win: { ...configuration.win, target: [{ target: "nsis", arch: [name] }] } },
  });
}

