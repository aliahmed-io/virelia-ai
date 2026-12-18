import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const directory = fileURLToPath(new URL(".", import.meta.url));
const server = URL.canParse(process.env.APP_SERVER_URL ?? "") ? new URL(process.env.APP_SERVER_URL) : null;
if (!server || server.protocol !== "https:" || server.username || server.password ||
    server.pathname !== "/" || server.search || server.hash) {
  throw new Error("Set APP_SERVER_URL to the HTTPS origin of the deployed Family Health server.");
}
const version = process.env.APP_VERSION || "1.0.0";
const build = process.env.APP_BUILD_NUMBER || "1";
if (!/^\d+\.\d+\.\d+$/.test(version) || !/^[1-9]\d{0,8}$/.test(build)) {
  throw new Error("Use major.minor.patch for APP_VERSION and a positive integer for APP_BUILD_NUMBER.");
}

const generated = join(directory, "Generated");
const assets = join(generated, "Assets.xcassets");
const icon = join(assets, "AppIcon.appiconset");
mkdirSync(icon, { recursive: true });
writeFileSync(join(generated, "server.json"), JSON.stringify({ origin: server.origin }));
writeFileSync(join(generated, "Release.xcconfig"), `MARKETING_VERSION = ${version}\nCURRENT_PROJECT_VERSION = ${build}\n`);
writeFileSync(join(assets, "Contents.json"), JSON.stringify({ info: { author: "xcode", version: 1 } }));
writeFileSync(join(icon, "Contents.json"), JSON.stringify({
  images: [{ filename: "Icon.png", idiom: "universal", platform: "ios", size: "1024x1024" }],
  info: { author: "xcode", version: 1 },
}));
if (process.argv.includes("--config-only")) process.exit(0);
execFileSync("sips", [
  "-z", "1024", "1024", join(directory, "../../public/icon-512.png"),
  "--out", join(icon, "Icon.png"),
], { stdio: "inherit" });
execFileSync("xcodegen", ["generate"], { cwd: directory, stdio: "inherit" });
