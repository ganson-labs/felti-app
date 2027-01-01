/**
 * Felti on a Linux computer without a screen: the line installs a service, which goes on after the
 * person has left and keeps its agent through a repeated line and a restart. The agent's browser
 * opens a page once the command it names has been run. Felti goes away the way install.md says,
 * leaving the agent for a Felti that comes back.
 *
 *   node server.mjs <folder with a folder per version> 0.2.0 [0.2.2]
 *
 * It takes the last version, the one that is about to come out. If the one before it has a file for a
 * server too, the line then brings that one up to the last while its agent works. 0.2.0 had none.
 */
import * as NodeAssert from "node:assert/strict";
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeNet from "node:net";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import {
  address,
  answers,
  asked,
  changes,
  FELTI,
  home,
  keep,
  line,
  meet,
  onlyPublished,
  publish,
  received,
  site,
  sleep,
  state,
  step,
  told,
  trial,
  until,
  userdata,
} from "./computer.mjs";

const [files, earlier] = process.argv.slice(2);
const version = process.argv.at(-1);
const { username } = NodeOS.userInfo();
const run = (program, ...args) => {
  const { status, stdout, stderr } = NodeChildProcess.spawnSync(program, args, {
    encoding: "utf8",
  });
  return { status, said: `${stdout ?? ""}${stderr ?? ""}`.trim() };
};
const guide = NodeFS.readFileSync(new URL("install.md", import.meta.url), "utf8");
/** Every command comes in a session of its own that ends with it, as over SSH. */
const signIn = [
  ..."sudo systemd-run --quiet --pipe --wait --collect --property=PAMName=login".split(" "),
  `--uid=${username}`,
  `--working-directory=${home}`,
  // What a new Ubuntu gives everybody. GitHub's own has more.
  ..."env PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin".split(" "),
];
/** What a person types there. It has to succeed, and answers with what it printed. */
function type(text) {
  const [program, ...args] = [...signIn, "sh", "-c", text];
  const { status, said } = run(program, ...args);
  NodeAssert.equal(status, 0, `${text}: ${said}`);
  return said;
}
const install = () => line({ says: /works in the background/, through: signIn });
/** A link into the Felti of the server, opened on the server itself. It stays out of the log. */
function link() {
  const [, token] = /\/pair\S*#token=(\S+)/.exec(type("~/.local/bin/felti pair")) ?? [];
  NodeAssert.ok(token, "felti pair gave no link");
  return `${state().origin}/pair#token=${token}`;
}
/**
 * Every file of the agents' houses and what is in it. A database folds its own journal into itself
 * when Felti stops, so of those only the names count.
 */
function houses() {
  const folder = NodePath.join(FELTI.folder, "felti", "feltis");
  return Object.fromEntries(
    NodeFS.readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((item) => item.isFile() && !/\.sqlite-(wal|shm)$/.test(item.name))
      .map((item) => NodePath.join(item.parentPath, item.name))
      .sort()
      .map((file) => [
        NodePath.relative(folder, file),
        file.endsWith(".sqlite") || NodeCrypto.hash("sha256", NodeFS.readFileSync(file)),
      ]),
  );
}
/** The agent's session in which it was told to say this. */
function session(text) {
  const rows = NodeFS.readFileSync(`${received}.sessions`, "utf8").split("\n");
  const row = rows.find((row) => row.endsWith(` ${text}`));
  NodeAssert.ok(row, `the agent never heard: ${text}`);
  return row.split(" ")[0];
}
/** Gives the service the free agent, which it takes when it starts, and meets somebody in a browser. */
async function acquaint(which, more = []) {
  const { pid } = state();
  const settings = [
    "",
    `FELTI_RELEASE_URL=${address}`,
    "FELTI_DEFAULT_PROVIDER=recorder",
    "FELTI_DEFAULT_MODEL=recorder",
    ...more,
    "",
  ];
  NodeFS.appendFileSync(NodePath.join(FELTI.folder, "service.env"), settings.join("\n"));
  type("~/.local/bin/felti service restart");
  await until("the service to be another one", () => state() && state().pid !== pid);
  await answers(which);
  return meet(link());
}
/** What Felti and its agent have left running. */
const left = () => run("pgrep", "-fa", `${FELTI.folder}/runtime|try/agent.mjs`).said;
/** The service is only for this computer until the person opens it with `felti up`. */
function closedToOthers() {
  const { said } = run("ss", "-Hltn", `sport = :${new URL(state().origin).port}`);
  NodeAssert.ok(said, "nobody listens");
  for (const row of said.split("\n")) NodeAssert.match(row, /\s(127\.0\.0\.1|\[::1\]):/, row);
}
/** Whether somebody else could listen there now. */
const free = (port) =>
  new Promise((resolve) => {
    const server = NodeNet.createServer();
    server.once("error", () => resolve(false));
    server.listen(port, () => server.close(() => resolve(true)));
  });

await trial(async () => {
  NodeAssert.ok(!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY, "there is a screen here");
  NodeAssert.ok(!NodeFS.existsSync(FELTI.folder), "Felti has been here before");
  // On a new server nothing of a person runs after they have left.
  run("sudo", "loginctl", "disable-linger", username);
  const lingers = () => run("loginctl", "show-user", username, "--property=Linger").said;
  NodeAssert.notEqual(lingers(), "Linger=yes");

  step(`A server without Felti: the line installs ${version} as a service`);
  publish(files, version);
  const started = Date.now();
  await install();
  const first = await answers(version);
  console.log(`Answers after ${Math.round((Date.now() - started) / 1000)} s.`);
  onlyPublished(NodePath.join(FELTI.folder, "runtime", "versions", version, "packs"));
  NodeAssert.equal(lingers(), "Linger=yes");
  closedToOthers();
  // The system ends what a person has left running ten seconds after they have gone.
  await sleep(20_000);
  NodeAssert.equal((await answers(version)).pid, first.pid, "the service left with the person");
  console.log(type("~/.local/bin/felti service status"));

  step("It restarts with an agent, who is met from a browser");
  const conversation = await acquaint(version);
  await conversation.picture("met");

  step("The line runs again: the service goes on, and nothing is downloaded");
  const open = state();
  const loads = () => asked.filter((path) => path.startsWith("/files/")).length;
  const before = loads();
  await install();
  NodeAssert.deepEqual(state(), open, "the line restarted the service");
  NodeAssert.equal(loads(), before, "the line downloaded Felti again");

  step("The service restarts: the agent goes on with the conversation");
  type("~/.local/bin/felti service restart");
  await until("the service to be another one", () => state() && state().pid !== open.pid);
  const { origin, pid } = await answers(version);
  closedToOthers();
  // Loaded anew, the page shows only what the server has kept.
  await conversation.reload();
  await conversation.kept();
  await conversation.begin("do: say Still here");
  await until("an answer after the restart", () => conversation.says("Still here"));
  NodeAssert.equal(session("Still here"), session("Kept by Felti"), "the agent began anew");
  await conversation.picture("after-the-restart");

  step(
    "The agent's browser: it names the command that lets it start here, and then it opens a page",
  );
  NodeFS.writeFileSync(
    NodePath.join(site, "page.html"),
    "<title>Seen by the agent</title><body style='background:#1d6b45;color:white;font:60px sans-serif'>Seen by the agent",
  );
  let looks = 0;
  const look = async () => {
    await conversation.begin(`do: browse ${address}/page.html`);
    looks += 1;
    const file = `${received}.browsed`;
    const all = () =>
      NodeFS.existsSync(file) ? NodeFS.readFileSync(file, "utf8").trim().split("\n") : [];
    await until("the agent to look", () => all().length === looks, 240);
    return JSON.parse(all().at(-1));
  };
  const refusal = await look();
  console.log(refusal.words);
  NodeAssert.ok(refusal.refused, "the browser started on a server that was not made ready");
  NodeAssert.match(refusal.words, /blocks the sandbox/);
  const [, named] = /`(sudo [^`]+)`/.exec(refusal.words) ?? [];
  NodeAssert.ok(named, "the refusal names no command");
  type(named);
  const seen = await look();
  NodeAssert.equal(seen.refused, false, seen.words);
  const { title, screenshotPath } = seen.page;
  NodeAssert.equal(title, "Seen by the agent");
  keep(screenshotPath, "page-the-agent-saw.png");
  // A bare server has none of the browser's libraries either. The command as install.md gives it
  // sees what the browser lacks only if it finds the home by itself.
  // apt takes this machine's Chrome along, which the next story still needs.
  type("sudo cp -a /opt/google/chrome /opt/chrome-kept");
  type("sudo apt-get remove --yes libnss3");
  const [, early] = /`(sudo [^`]+ browser setup)`/.exec(guide);
  NodeAssert.match(type(early), /This host is ready/);
  type("dpkg --status libnss3 | grep -q 'ok installed'");
  type("sudo rm -rf /opt/google/chrome && sudo mv /opt/chrome-kept /opt/google/chrome");
  type("sudo ln -sf /opt/google/chrome/google-chrome /usr/bin/google-chrome");
  NodeAssert.equal(type("find ~/.felti -user root"), "", "it left files the person cannot change");

  step("Felti is removed the way install.md says: the port is free, the houses are in place");
  const kept = houses();
  NodeAssert.ok(Object.keys(kept).length, "there was no house");
  const [ours] = /^- \*\*A server:.*$/m.exec(guide);
  for (const [, text] of ours.matchAll(/`([^`]+)`/g)) console.log(`${text}\n${type(text)}`);
  NodeAssert.ok(await free(new URL(origin).port), "somebody still listens on the port");
  await until("the server and the agent to end", () => !left(), 30);
  NodeAssert.equal(
    run("find", NodePath.join(home, ".config/systemd"), "-iname", "*felti*").said,
    "",
  );
  NodeAssert.ok(!NodeFS.existsSync(NodePath.join(home, ".local/bin/felti")), "the command is left");
  NodeAssert.deepEqual(houses(), kept, "the houses changed");

  step("Felti comes back: the agent is there with the conversation");
  await install();
  NodeAssert.notEqual((await answers(version)).pid, pid);
  await conversation.reload();
  await conversation.kept();
  await conversation.begin("do: say Back again");
  await until("an answer after the removal", () => conversation.says("Back again"));
  NodeAssert.equal(session("Back again"), session("Kept by Felti"), "the agent began anew");
  await conversation.picture("back");

  const drafts = NodeFS.readdirSync(NodePath.join(files, earlier));
  if (earlier === version || !drafts.some((name) => /^felti-.+\.tar\.gz$/.test(name))) {
    console.log("\nThere is no earlier Felti for a server, so nothing is updated.");
    return;
  }
  step(
    `A server that has ${earlier}, with an agent at work: the line puts ${version} in its place`,
  );
  await conversation.close();
  type("~/.local/bin/felti service uninstall");
  await until("the server and the agent to end", () => !left(), 30);
  type("rm -r ~/.felti");
  await update(false);
  // Earlier servers have no browser check. Keep testing the line across that boundary too.
  if (earlier.localeCompare("0.2.8", "en", { numeric: true }) >= 0) {
    type("~/.local/bin/felti service uninstall");
    await until("the server and the agent to end", () => !left(), 30);
    type("rm -r ~/.felti");
    NodeFS.writeFileSync(received, "");
    NodeFS.writeFileSync(received + ".sessions", "");
    await update(true);
  }
  if (earlier.localeCompare("0.2.10", "en", { numeric: true }) >= 0) {
    type("~/.local/bin/felti service uninstall");
    await until("the server and the agent to end", () => !left(), 30);
    type("rm -r ~/.felti");
    NodeFS.writeFileSync(received, "");
    NodeFS.writeFileSync(received + ".sessions", "");
    await byItself();
  }
});

/** Nobody presses anything. The launcher's way back is tried by T3 Code's own tests. */
async function byItself() {
  step(`${earlier} becomes ${version} by itself once its agent is done`);
  publish(files, earlier);
  await install();
  await answers(earlier);
  publish(files, version);
  // Nobody can wait here for a day.
  const soon = ["FELTI_UPDATE_AGE_MS=0", "FELTI_UPDATE_QUIET_MS=20000"];
  const older = await acquaint(earlier, [...soon, "FELTI_AUTONOMY_TICK_MS=2000"]);
  const { pid } = state();
  await older.begin("do: run 90");
  await until("the agent to start", told("do: run 90"));
  await until("the answer", () => older.says("Finished."));
  NodeAssert.equal(state().pid, pid, "the service restarted under the hands of its agent");
  await until(`${version} to start`, () => state()?.serverVersion === version, 300);
  await answers(version);
  closedToOthers();
  await older.reload();
  await older.kept();
  for (const words of ["After the update", "And later"]) {
    await older.begin(`do: say ${words}`);
    await until(words, () => older.says(words));
  }
  const heard = NodeFS.readFileSync(received, "utf8");
  const news = /Felti updated itself while|Felti сама обновилась,/g;
  NodeAssert.equal([...heard.matchAll(news)].length, 1, "the agent hears of it in one turn");
  await older.picture("updated-by-itself");
  await older.close();
}

async function update(browser) {
  step(`${earlier} to ${version} during a turn by ${browser ? "browser" : "install line"}`);
  publish(files, earlier);
  await install();
  await answers(earlier);
  const older = await acquaint(earlier);
  await older.begin("do: say Before the update");
  await until("an answer before the update", () => older.says("Before the update"));
  await older.begin("do: run 600");
  await until("the agent to start", told("do: run 600"));
  const [shape, house] = [changes(), Object.keys(houses())];
  publish(files, version);
  const from = asked.length;
  if (browser) {
    await older.ask("window.beforeUpdate = true");
    await older.ask(`document.querySelector('a[href$="/household"]').click()`);
    await older.click("[data-felti-updates]");
    await until("the offered version", () =>
      older.ask(`document.body.innerText.includes("${version}")`),
    );
    await older.ask(
      "document.querySelector('[data-felti-updates]').scrollIntoView({block:'center'})",
    );
    await older.picture("offered");
    await older.phone(true);
    await until("phone layout", () => older.ask("innerWidth === 390"));
    await older.ask(
      "document.querySelector('[data-felti-updates]').scrollIntoView({block:'center'})",
    );
    await older.picture("phone-offer");
    await older.click(":has(> [data-felti-updates]) [data-sidebar-update] button");
    await until("a warning about the working agent", () =>
      older.ask("!!document.querySelector('[data-felti-update-working]')"),
    );
    await older.ask(
      "Promise.all(document.querySelector('[role=alertdialog]').getAnimations({subtree:true}).filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))).then(() => true)",
    );
    await older.picture("working");
    await older.click("[role=alertdialog] button:last-child");
  } else await install();
  await answers(version);
  if (browser) {
    NodeAssert.ok(asked.slice(from).includes("/SHA256SUMS"));
    NodeAssert.ok(asked.slice(from).includes(`/v${version}/SHA256SUMS`));
    NodeAssert.ok(
      asked.slice(from).some((path) => path.endsWith(`/felti-${version}-linux-x64.tar.gz`)),
    );
    const archive = NodePath.join(FELTI.folder, "runtime/before-server-update.tar.zst");
    NodeAssert.ok(NodeFS.statSync(archive).size > 0);
    await until("the new window without a manual reload", () =>
      older.ask("!window.beforeUpdate && !!document.querySelector('[data-felti-updates]')"),
    );
    await older.click("[data-felti-updates]");
    await until("the current version", () =>
      older.ask("/Felti is up to date|Стоит последняя версия/.test(document.body.innerText)"),
    );
    await older.ask(
      "document.querySelector('[data-felti-updates]').scrollIntoView({block:'center'})",
    );
    await older.picture("new-version");
    await older.phone(false);
    await older.click("[data-felti-row=tosya]");
  }
  closedToOthers();
  const goOn = "Continue where you left off";
  await until("the agent to go on", told(goOn));
  if (!browser) await older.reload();
  await older.kept();
  await older.begin("do: say After the update");
  await until("an answer after the update", () => older.says("After the update"));
  NodeAssert.equal(session("After the update"), session("Before the update"), "it began anew");
  // The agent is told once to go on, and nobody gives it the same task again.
  const heard = NodeFS.readFileSync(received, "utf8");
  for (const words of [goOn, "do: run 600"])
    NodeAssert.equal(heard.split(words).length - 1, 1, `the agent heard: ${words}`);
  await older.picture(browser ? "after-the-button" : "after-the-update");
  await older.close();
  const now = houses();
  NodeAssert.deepEqual(
    house.filter((file) => !(file in now)),
    [],
    "files of the houses are gone",
  );
  console.log(`The database: ${shape} changes before, ${changes()} now`);
  // Two builds of the same sources change nothing, and then there is nothing to go back to. An
  // update from the window has the archive of the whole home instead, and its launcher drops its own.
  const copy = NodePath.join(userdata(), "runtime/db-backup/before-last-update/database");
  if (!browser && changes() > shape)
    NodeAssert.ok(NodeFS.existsSync(copy), "no copy of the database");
}
