/**
 * Runs the line where Felti already is: closed, damaged, older and at work, newer. After each there is
 * one Felti, its conversation is there, and one sentence has said what happened.
 *
 *   node over.mjs <folder with a folder per version> 0.2.0 0.2.2
 */
import * as NodeAssert from "node:assert/strict";
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import {
  answers,
  asked,
  changes,
  FELTI,
  home,
  line,
  mac,
  meet,
  photograph,
  publish,
  quit,
  received,
  state,
  step,
  told,
  trial,
  until,
  userdata,
  windows,
} from "./computer.mjs";

const [files, version, next] = process.argv.slice(2);
const downloads = () => asked.filter((path) => path.startsWith("/files/")).length;

/** Every Felti a person could find on this computer. */
function copies() {
  const list = (program, ...args) =>
    NodeChildProcess.spawnSync(program, args, { encoding: "utf8" })
      .stdout.split(/\r?\n/)
      .map((text) => text.trim())
      .filter(Boolean);
  if (windows)
    return list(
      "powershell",
      "-NoProfile",
      "-Command",
      `Get-ItemProperty HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*, HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\* -ErrorAction Ignore |
         Where-Object DisplayName -like 'Felti*' | ForEach-Object { 'program ' + $_.DisplayName }
       Get-ChildItem "$env:LOCALAPPDATA\\Programs", $env:ProgramFiles -Recurse -Filter Felti.exe -ErrorAction Ignore | ForEach-Object { 'file ' + $_.FullName }
       Get-ChildItem "$env:APPDATA\\Microsoft\\Windows\\Start Menu", "$HOME\\Desktop" -Recurse -Filter 'Felti*.lnk' -ErrorAction Ignore | ForEach-Object { 'shortcut ' + $_.FullName }`,
    );
  if (mac)
    return list("find", "/Applications", home, "-maxdepth", "3", "-name", "Felti*.app", "-prune");
  const entries = NodePath.join(home, ".local/share/applications");
  return [
    // The drafts this trial serves lie under the home folder too.
    ...list(
      "find",
      home,
      "-path",
      NodePath.resolve(files),
      "-prune",
      "-o",
      "-name",
      "Felti*.AppImage",
      "-print",
    ),
    ...list("grep", "-lr", "^Name=Felti", entries),
  ];
}

await trial(async () => {
  publish(files, version);
  await line();
  await answers(version);
  await quit();
  const alone = copies();
  console.log(alone.join("\n"));

  /** One Felti, open, with its conversation. */
  async function still(which) {
    await answers(which);
    // Windows writes the version in its list of programs.
    const one = alone.map((text) => text.replace(version, which));
    NodeAssert.deepEqual(copies(), one, "a second Felti appeared");
    await conversation.reopen();
  }

  step("The same version, closed: the line only opens it");
  const before = downloads();
  await line({ says: /0\.2\.\d+ is already installed and open/ });
  NodeAssert.equal(downloads(), before, "it was downloaded once more");
  await answers(version);
  await quit();
  const conversation = await meet();

  step("A file of the program is gone: the line repairs it");
  await quit();
  if (windows || mac) NodeFS.rmSync(FELTI.program, { maxRetries: 20, retryDelay: 500 });
  // On Linux the program is one file, and without it there is no Felti to repair.
  else NodeFS.truncateSync(FELTI.program, 50_000_000);
  if (!mac)
    NodeAssert.match(await line({ language: "ru-RU", says: /Felti открыта/ }), /повреждена/);
  else NodeAssert.match(await line(), /is damaged. Repairing it/);
  await still(version);

  step(`${version} is open and works: the line puts ${next} in its place, and the work goes on`);
  await conversation.begin("do: run 600");
  await until("the agent to start", told("do: run 600"));
  publish(files, next);
  const untouched = changes();
  const said = await line();
  NodeAssert.match(said, new RegExp(`${version} is here already. Putting ${next} in its place`));
  const goOn = "Continue where you left off";
  await until("the agent to go on", told(goOn));
  await photograph("over-an-older-one", 3);
  await still(next);
  const heard = NodeFS.readFileSync(received, "utf8");
  for (const words of [goOn, "do: run 600"])
    NodeAssert.equal(heard.split(words).length - 1, 1, `the agent heard: ${words}`);

  step(`${next} is newer than ${version}, the released one, and works: it stays`);
  publish(files, version);
  const open = state();
  await conversation.begin("do: run 46");
  await until("the agent to start", told("do: run 46"));
  const given = downloads();
  await line({ says: new RegExp(`${next} on this computer is newer than ${version}.*It stays`) });
  if (!mac) await line({ language: "ru-RU", says: /новее, чем .* Она остаётся/ });
  NodeAssert.deepEqual(state(), open, "the line closed it");
  await until("the answer", () => conversation.says("Finished."));
  await quit();
  await line({ says: /It stays, and it is open/ });
  NodeAssert.equal(downloads(), given, "something was downloaded");
  await still(next);

  if (changes() > untouched) {
    step(`${version} cannot read what ${next} has written: the copy from before leads back`);
    // Windows has no earlier Felti to put back: Setup has already replaced it.
    if (!windows) {
      await line({ which: version, refuses: /did not open. The earlier Felti is back/ });
      await still(next);
    }
    await quit();
    const kept = NodePath.join(userdata(), "runtime", "db-backup", "before-last-update");
    const database = NodePath.join(userdata(), "statev2.sqlite");
    for (const end of ["", "-wal", "-shm"]) {
      NodeFS.rmSync(database + end, { force: true });
      const copy = NodePath.join(kept, `database${end}`);
      if (NodeFS.existsSync(copy)) NodeFS.copyFileSync(copy, database + end);
    }
  }

  step(`${version} is asked for by its number: it takes the place of ${next}`);
  await line({ which: version });
  await still(version);
});
