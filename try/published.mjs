/**
 * What anybody gets today: runs the line from https://felti.ganson.io as it stands and waits until
 * Felti has opened. For the minutes after a release, on a machine nobody lives on.
 *
 *   node published.mjs 0.2.0
 */
import * as NodeAssert from "node:assert/strict";
import * as NodeChildProcess from "node:child_process";
import { answers, mac, photograph, step, trial, windows } from "./computer.mjs";

const [version] = process.argv.slice(2);
const [program, ...args] = windows
  ? ["powershell", "-NoProfile", "-Command", "irm https://felti.ganson.io/install.ps1 | iex"]
  : ["sh", "-c", "curl -fsSL https://felti.ganson.io/install.sh | sh"];
await trial(async () => {
  step(`The published line installs and opens ${version}`);
  // The other trials point a Mac at a release of their own.
  if (mac) NodeChildProcess.spawnSync("launchctl", ["unsetenv", "FELTI_RELEASE_URL"]);
  const started = Date.now();
  const { status } = NodeChildProcess.spawnSync(program, args, { stdio: "inherit" });
  NodeAssert.equal(status, 0, "the line did not finish");
  const { origin } = await answers(version);
  console.log(`Felti ${version} answers at ${origin}, ${(Date.now() - started) / 1000} s`);
  await photograph("published");
});
