import { pathToFileURL } from "node:url";

export function releaseSettings(env = process.env) {
  const origin = URL.canParse(env.APP_SERVER_URL ?? "") ? new URL(env.APP_SERVER_URL) : null;
  if (!origin || origin.protocol !== "https:" || origin.username || origin.password ||
    origin.pathname !== "/" || origin.search || origin.hash) {
    throw new Error("APP_SERVER_URL must be the HTTPS origin of the Family Health website.");
  }
  if (!/^\d+\.\d+\.\d+$/.test(env.APP_VERSION ?? "") || !/^[1-9]\d{0,8}$/.test(env.APP_BUILD_NUMBER ?? "")) {
    throw new Error("Specify an app version (major.minor.patch) and a shared positive build number of at most nine digits.");
  }
  return { origin: origin.origin, version: env.APP_VERSION, build: env.APP_BUILD_NUMBER };
}

export async function verifyReleaseOrigin(origin, request = fetch) {
  async function sameOrigin(path) {
    let response;
    try {
      response = await request(new URL(path, origin), { redirect: "manual", signal: AbortSignal.timeout(15_000) });
    } catch {
      throw new Error(`Could not connect to ${origin}${path} within the release check.`);
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (location && new URL(location, origin).origin !== origin) {
        throw new Error(`${path} redirects outside the app's configured website. Check deployment protection or redirects.`);
      }
    }
    return response;
  }

  const health = await sameOrigin("/api/health");
  if (health.status !== 200 || (await health.json().catch(() => null))?.status !== "ok") {
    throw new Error(`The website is not ready for the app. Health returned HTTP ${health.status} without a ready status.`);
  }
  for (const locale of ["ar", "en"]) {
    const directory = await sameOrigin(`/${locale}/directory`);
    await directory.body?.cancel();
    if (directory.status !== 200) throw new Error(`The ${locale} directory returned HTTP ${directory.status}.`);

    const records = await sameOrigin(`/${locale}/portal`);
    const location = records.headers.get("location");
    await records.body?.cancel();
    if (records.status < 300 || records.status >= 400 || !location ||
      new URL(location, origin).pathname !== `/${locale}/login`) {
      throw new Error(`Signed-out patient records did not redirect to the ${locale} sign-in page.`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { origin, version, build } = releaseSettings();
    await verifyReleaseOrigin(origin);
    console.log(`Family Health ${version} (build ${build}) can reach ${origin}. Health, both directories, and both sign-in redirects passed.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
