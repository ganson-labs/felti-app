/**
 * Makes the folder that https://felti.ganson.io serves: the lines that install Felti, the lists it
 * reads for a new version, and the checksums. The files may lie anywhere, so lists hold addresses.
 * A release that lacks a file somebody's computer will ask for is refused. `--part` is for one
 * system's files: a build of its own, or a trial.
 */
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeStreamPromises from "node:stream/promises";
import { listReleases } from "./releases.mjs";

const [files, address, site, part] = process.argv.slice(2);
const notes = NodeFS.readFileSync(new URL("notes.md", import.meta.url), "utf8").replaceAll(
  "\r",
  "",
);
const releases = new Map();
for (const section of notes.trim().split(/^## /m).slice(1)) {
  const [version, ...lines] = section.split("\n");
  const body = lines.join("\n").trim();
  const [note, ru, extra] = body.split(/^---$/m).map((text) => text.trim());
  if (
    !/^\d+\.\d+\.\d+$/.test(version) ||
    releases.has(version) ||
    !note ||
    !ru ||
    extra !== undefined
  )
    throw new Error(
      `Check notes.md for ${version}: one section, English and Russian separated by ---.`,
    );
  releases.set(version, { body, version, note, ru });
}
function releaseNotes(version) {
  const current = releases.get(version);
  if (!current) throw new Error(`Missing release notes for ${version} in notes.md.`);
  return current;
}
if (files === "--notes") {
  NodeFS.writeFileSync(1, releaseNotes(address).body + "\n");
  process.exit(0);
}
if (!site || (part && part !== "--part")) {
  console.error(
    "node release.mjs <folder with the files> <their address> <where to write> [--part]",
  );
  process.exit(2);
}
const names = NodeFS.readdirSync(files);
const at = (name) => `${address.replace(/\/+$/, "")}/${name}`;
const write = (name, text) => {
  NodeFS.mkdirSync(NodePath.dirname(NodePath.join(site, name)), { recursive: true });
  NodeFS.writeFileSync(NodePath.join(site, name), text);
};

if (!part) {
  const line = NodeFS.readFileSync(NodePath.join(import.meta.dirname, "install.sh"), "utf8");
  // What install.sh looks for on each computer, and what install.ps1 does on its only one. Nobody
  // builds Linux for ARM yet, and the line says so there.
  const wanted = [...line.matchAll(/file='([^']+)'/g)]
    .map((match) => match[1])
    .filter((end) => !/arm64\\.(AppImage|tar)/.test(end));
  for (const end of [...wanted, "-x64\\.exe"])
    if (!names.some((name) => new RegExp(`${end}$`).test(name)))
      throw new Error(`The line will ask for a file that ends in ${end}, and ${files} has none.`);
}

const lists = new Map();
const versions = new Set();
for (const name of names.filter((name) => /^latest.*\.yml$/.test(name))) {
  const list = NodeFS.readFileSync(NodePath.join(files, name), "utf8");
  versions.add(/^version: (.+)$/m.exec(list)[1]);
  const named = [...list.matchAll(/^ *(?:- )?(?:url|path): (.+)$/gm)].map((match) => match[1]);
  const absent = named.filter((file) => !names.includes(file));
  if (absent.length) throw new Error(`${name} names ${absent[0]}, which is not in ${files}.`);
  lists.set(
    name,
    list.replace(/^( *(?:- )?(?:url|path): )(.+)$/gm, (_, key, file) => key + at(file)),
  );
}
if (versions.size !== 1)
  throw new Error(`One release has one version, here are: ${[...versions].join(", ") || "none"}.`);

const [version] = versions;
const { note, ru } = releaseNotes(version);
// Electron's {version, note} works in older apps. Felti also carries the other language so
// switching the window's language doesn't require another update check.
const history = Array.from(releases.values())
  .filter((entry) => entry.version.localeCompare(version, "en", { numeric: true }) <= 0)
  .sort((a, b) => b.version.localeCompare(a.version, "en", { numeric: true }))
  .map(({ version, note, ru }) => ({ version, note, ru }));
for (const [name, list] of lists) {
  if (/^releaseNotes:/m.test(list)) throw new Error(`${name} already has release notes.`);
  const whole = `${list.trimEnd()}\nreleaseNotes: ${JSON.stringify(history)}\n`;
  write(name, whole);
  // A Felti that updates itself takes this very release, even when a newer one is out.
  write(`v${version}/${name}`, whole);
}
write(`v${version}/release.json`, JSON.stringify({ version, at: Date.now(), note, ru }) + "\n");
const sums = [];
for (const name of names.filter((name) =>
  /^(Felti-.+\.(exe|dmg|zip|AppImage)|felti-.+\.tar\.gz)$/.test(name),
)) {
  const hash = NodeCrypto.createHash("sha256");
  await NodeStreamPromises.pipeline(NodeFS.createReadStream(NodePath.join(files, name)), hash);
  sums.push(`${hash.digest("hex")}  ${at(name)}\n`);
}
write("SHA256SUMS", sums.join(""));
// FELTI_VERSION asks for this one, so earlier folders stay when a new version is published.
write(`v${version}/SHA256SUMS`, sums.join(""));

for (const name of ["install.sh", "install.ps1", "install.md"])
  write(name, NodeFS.readFileSync(NodePath.join(import.meta.dirname, name)));
listReleases(site);
console.log(`Felti ${version}: ${NodeFS.readdirSync(site).join(", ")}`);
