/**
 * Nobody presses anything: an installed Felti waits until its agent is done, takes the next version
 * and starts it, and the agent says so. Then the same once more with a version that falls over as
 * soon as it starts: the former one comes back with the conversations and does not try it again.
 * Both versions have to know how to update themselves, so the first one is 0.2.10 or later.
 *
 *   node itself.mjs <folder with a folder per version> 0.2.10 0.2.11
 */
import * as NodeAssert from "node:assert/strict";
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import {
  alive,
  answers,
  asked,
  bringAgent,
  databaseFromBefore,
  FELTI,
  keep,
  line,
  mac,
  openWindow,
  photograph,
  profile,
  publish,
  quit,
  received,
  sleep,
  state,
  step,
  told,
  trial,
  until,
  userdata,
  windows,
} from "./computer.mjs";

const [files, version, next] = process.argv.slice(2);
/** Nobody can wait here for a day, and the looks of the watch are short. */
const SOON = {
  FELTI_UPDATE_AGE_MS: "0",
  FELTI_UPDATE_QUIET_MS: "20000",
  FELTI_AUTONOMY_TICK_MS: "2000",
  FELTI_RETURN_LOOK_MS: "500",
};
const settings = NodePath.join(FELTI.folder, "felti", "settings.json");
const own = () => JSON.parse(NodeFS.readFileSync(settings, "utf8")).ownUpdate ?? {};
const journal = NodePath.join(userdata(), "logs", "felti-return.log");
const NEWS = { en: "Felti updated itself", ru: "Felti сама обновилась" };
const heard = () => {
  const text = NodeFS.readFileSync(received, "utf8");
  return Object.values(NEWS).reduce((sum, words) => sum + text.split(words).length - 1, 0);
};

/** Ends the whole app at once, as a crash does. The watch runs from a folder of its own and stays. */
function fall() {
  if (windows)
    NodeChildProcess.spawnSync("powershell", [
      "-NoProfile",
      "-Command",
      `Get-Process Felti -ErrorAction Ignore | ? Path -eq '${FELTI.program}' | Stop-Process -Force`,
    ]);
  else if (mac) NodeChildProcess.spawnSync("pkill", ["-KILL", "-f", "^/Applications/Felti.app/"]);
  else {
    const lock = NodeFS.readlinkSync(NodePath.join(profile(FELTI), "SingletonLock"));
    for (const pid of [Number(lock.split("-").at(-1)), state().pid])
      if (alive(pid)) process.kill(pid, "SIGKILL");
  }
}

await trial(async () => {
  if (version.localeCompare("0.2.10", "en", { numeric: true }) < 0) {
    console.log(`${version} does not know how to update itself yet, so there is nothing to try.`);
    return;
  }
  step(`${version} is installed, and an agent works in it while ${next} is out`);
  publish(files, version);
  await line();
  await answers(version);
  await quit();
  bringAgent();
  publish(files, next);
  const from = asked.length;
  const window = await openWindow(undefined, SOON);
  const open = await answers(version);
  await window.press("/^(Tosya|Тося)$/");
  await window.press("/^(Meet|Познакомиться)$/");
  await window.tell("do: say Kept by Felti");
  await until("the conversation", () => window.says("Kept by Felti"));
  await window.tell("do: run 90");
  await until("the agent to start", told("do: run 90"));
  await until("the answer", () => window.says("Finished."));
  NodeAssert.deepEqual(state(), open, "Felti restarted under the hands of its agent");

  step("The agent is done and nobody is here: it updates itself");
  await answers(next, FELTI, 600);
  NodeAssert.ok(asked.slice(from).includes("/releases.json"), "it did not read the list");
  NodeAssert.equal(own().reached, next);
  await photograph("updated-by-itself");
  await until("the watch to end", () => NodeFS.existsSync(journal), 120);
  NodeAssert.match(NodeFS.readFileSync(journal, "utf8"), /: updated\n/);
  await quit();
  const after = await openWindow(undefined, SOON);
  await answers(next);
  await until("the conversation from before", () => after.says("Kept by Felti"));
  for (const words of ["After the update", "And later"]) {
    await after.tell(`do: say ${words}`);
    await until(words, () => after.says(words));
  }
  NodeAssert.equal(heard(), 1, "the agent hears of it in one turn");

  step(`The same with a ${next} that falls over as soon as it starts`);
  await quit();
  databaseFromBefore();
  NodeFS.rmSync(journal);
  const { ownUpdate: _, ...rest } = JSON.parse(NodeFS.readFileSync(settings, "utf8"));
  NodeFS.writeFileSync(settings, JSON.stringify(rest));
  await line({ which: version });
  await answers(version);
  await quit();
  await openWindow(undefined, SOON);
  await answers(version);
  let falls = 0;
  await until(
    "the former version to come back",
    async () => {
      const now = state();
      if (now?.serverVersion === next && alive(now.pid)) {
        fall();
        falls += 1;
      }
      return (
        NodeFS.existsSync(journal) &&
        /the former version is back/.test(NodeFS.readFileSync(journal, "utf8"))
      );
    },
    900,
  );
  NodeAssert.ok(falls > 0, "the new version never started");
  const back = await answers(version);
  console.log(NodeFS.readFileSync(journal, "utf8"));
  keep(journal, "felti-return.log");
  await photograph("the-former-version-is-back");
  await quit();
  const again = await openWindow(undefined, SOON);
  await until("the conversation from before", () => again.says("Kept by Felti"));
  await again.tell("do: say Still with you");
  await until("an answer of the former version", () => again.says("Still with you"));
  const loads = () => asked.filter((path) => path.startsWith(`/files/${next}/`)).length;
  const before = loads();
  await sleep(60_000);
  NodeAssert.equal(loads(), before, "it takes the version that fell over once more");
  NodeAssert.equal((await answers(version)).serverVersion, back.serverVersion);
});
