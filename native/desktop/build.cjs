const { copyFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const value = process.env.APP_SERVER_URL;
const server = URL.canParse(value ?? "") ? new URL(value) : null;
if (!server || server.protocol !== "https:" || server.username || server.password ||
    server.pathname !== "/" || server.search || server.hash) {
  throw new Error("Set APP_SERVER_URL to the HTTPS origin of the deployed Family Health server.");
}

const { Arch, build, Platform } = require("electron-builder");
const targets = {
  win32: [Platform.WINDOWS, "nsis", "windows"],
  darwin: [Platform.MAC, "dmg", "macos"],
  linux: [Platform.LINUX, "AppImage", "linux"],
};
const platformTarget = targets[process.platform];
if (!platformTarget) throw new Error("Build on Windows, macOS, or Linux.");

const version = process.env.APP_VERSION;
if (version && !/^\d+\.\d+\.\d+$/.test(version)) throw new Error("APP_VERSION must use major.minor.patch.");

copyFileSync(join(__dirname, "../../public/icon-512.png"), join(__dirname, "icon.png"));
writeFileSync(join(__dirname, "server.json"), JSON.stringify({ origin: server.origin }));

const [platform, target, folder] = platformTarget;
if (folder === "macos" && process.env.REQUIRE_DESKTOP_SIGNING === "1" &&
    !(process.env.APPLE_ID && process.env.APPLE_APP_SPECIFIC_PASSWORD && process.env.APPLE_TEAM_ID)) {
  throw new Error("Set APPLE_ID, APPLE_APP_SPECIFIC_PASSWORD and APPLE_TEAM_ID to notarize the release.");
}
build({
  targets: folder === "macos" ? platform.createTarget(target, Arch.universal) : platform.createTarget(target),
  projectDir: __dirname,
  config: {
    directories: { output: `../../dist/desktop/${folder}` },
    ...(version && { extraMetadata: { version } }),
    forceCodeSigning: process.env.REQUIRE_DESKTOP_SIGNING === "1",
  },
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
