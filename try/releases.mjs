/**
 * The list a Felti reads to update itself (apps/server/src/felti/OwnUpdate.ts): which releases are
 * out, and since when. Each keeps its folder v<version> with its own lists, written by release.mjs.
 *   node releases.mjs <site>                        makes releases.json from these folders
 *   node releases.mjs <site> --withdraw <version>   nobody gets this release any more, by itself or
 *                                                   by the button: the one before it is the newest
 * Publish the site afterwards.
 */
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import { fileURLToPath } from "node:url";

const SAID = "release.json";
const LISTS = /^(?:latest.*\.yml|SHA256SUMS)$/;

export function listReleases(site) {
  const releases = NodeFS.readdirSync(site)
    .map((folder) => NodePath.join(site, folder, SAID))
    .filter((file) => NodeFS.existsSync(file))
    .map((file) => JSON.parse(NodeFS.readFileSync(file, "utf8")))
    .map(({ version, at }) => ({ version, at }))
    .sort((a, b) => b.version.localeCompare(a.version, "en", { numeric: true }));
  NodeFS.writeFileSync(NodePath.join(site, "releases.json"), JSON.stringify({ releases }) + "\n");
  return releases;
}

export function withdraw(site, version) {
  const folder = (name) => NodePath.join(site, `v${name}`);
  const before = listReleases(site);
  if (!before.some((release) => release.version === version))
    throw new Error(`${version} is not among the releases: ${before.map((r) => r.version)}.`);
  const newest = before.find((release) => release.version !== version);
  if (!newest) throw new Error(`${version} is the only release, and nothing would be left.`);
  // The line with FELTI_VERSION still finds its files by v<version>/SHA256SUMS.
  for (const name of NodeFS.readdirSync(folder(version)))
    if (name !== "SHA256SUMS") NodeFS.rmSync(NodePath.join(folder(version), name));
  if (before[0].version === version)
    for (const name of NodeFS.readdirSync(folder(newest.version)).filter((name) =>
      LISTS.test(name),
    ))
      NodeFS.copyFileSync(NodePath.join(folder(newest.version), name), NodePath.join(site, name));
  return listReleases(site);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [site, order, version] = process.argv.slice(2);
  if (!site || (order && (order !== "--withdraw" || !version))) {
    console.error("node releases.mjs <site> [--withdraw <version>]");
    process.exit(2);
  }
  const releases = order ? withdraw(site, version) : listReleases(site);
  console.log(`Newest first: ${releases.map((release) => release.version).join(", ")}`);
}
