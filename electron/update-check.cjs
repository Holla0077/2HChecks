const REPOSITORY = "Holla0077/2HChecks";
const RELEASES = "https://github.com/" + REPOSITORY + "/releases";
const API = "https://api.github.com/repos/" + REPOSITORY + "/releases/latest";

function versionParts(version) {
  return typeof version === "string" && /^v?\d+\.\d+\.\d+$/.test(version)
    ? version.replace(/^v/, "").split(".").map(Number)
    : undefined;
}

function getUpdate(release, installedVersion, arch) {
  const latest = versionParts(release.tag_name);
  const installed = versionParts(installedVersion);
  if (!latest || !installed || release.draft || release.prerelease) return;
  const difference = latest.map((part, index) => part - installed[index]).find(delta => delta !== 0);
  if (!(difference > 0)) return;

  const version = latest.join(".");
  const name = "CHEQBUK-Setup-" + version + "-" + arch + ".exe";
  const url = RELEASES + "/download/" + release.tag_name + "/" + name;
  const asset = release.assets?.find(candidate => candidate.name === name
    && candidate.state === "uploaded" && candidate.browser_download_url === url);
  return { version, url: asset ? url : undefined };
}

function createUpdateCheck({ app, dialog, net, ownerEdition = false }) {
  let checking = false;
  return async function checkForUpdates(window) {
    if (!window || window.isDestroyed() || checking) return;
    checking = true;
    try {
      const response = await net.fetch(API, {
        headers: { Accept: "application/vnd.github+json", "User-Agent": "CHEQBUK" },
        signal: AbortSignal.timeout(10000),
        redirect: "error",
      });
      if (window.isDestroyed()) return;
      if (response.status === 404) {
        await dialog.showMessageBox(window, { message: "No public CHEQBUK release is available on GitHub yet." });
        return;
      }
      if (!response.ok) throw new Error("GitHub request failed");

      const arch = process.arch;
      const update = getUpdate(await response.json(), app.getVersion(), arch);
      if (!update) {
        await dialog.showMessageBox(window, { message: "No newer CHEQBUK release is available." });
        return;
      }
      if (ownerEdition) {
        await dialog.showMessageBox(window, {
          message: "CHEQBUK " + update.version + " is available for customers.",
          detail: "Use the private CHEQBUK Owner installer to update this edition.",
        });
        return;
      }
      if (!update.url) {
        await dialog.showMessageBox(window, { message: "CHEQBUK " + update.version + " is available, but its " + arch + " installer is missing." });
        return;
      }
      const choice = await dialog.showMessageBox(window, {
        type: "info",
        message: "CHEQBUK " + update.version + " is available.",
        detail: "Save the Windows " + arch + " installer directly from CHEQBUK. Run it when you’re ready to update.",
        buttons: ["Download installer", "Later"], defaultId: 0, cancelId: 1, noLink: true,
      });
      if (choice.response === 0 && !window.isDestroyed()) window.webContents.downloadURL(update.url);
    } catch {
      if (!window.isDestroyed()) await dialog.showMessageBox(window, {
        type: "warning", message: "CHEQBUK could not check GitHub for updates.",
        detail: "Try again in a moment.",
      });
    } finally {
      checking = false;
    }
  };
}

module.exports = { createUpdateCheck, getUpdate };
