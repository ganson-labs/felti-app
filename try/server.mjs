/**
 * Felti on a Linux computer without a screen: the line installs a service, which goes on after the
 * person has left and keeps its agent through a repeated line and a restart. The agent's browser
 * opens a page once the command it names has been run. Felti goes away the way install.md says,
 * leaving the agent for a Felti that comes back.
 *
 *   node server.mjs <folder with a folder per version> 0.2.0 [0.2.1]
 *
 * It takes the last version, the one that is about to come out: 0.2.0 had no file for a server.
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
  trial,
  until,
} from "./computer.mjs";

const [files] = process.argv.slice(2);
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
  const settings = ["", "FELTI_DEFAULT_PROVIDER=recorder", "FELTI_DEFAULT_MODEL=recorder", ""];
  NodeFS.appendFileSync(NodePath.join(FELTI.folder, "service.env"), settings.join("\n"));
  type("~/.local/bin/felti service restart");
  await until("the service to be another one", () => state() && state().pid !== first.pid);
  await answers(version);
  const conversation = await meet(link());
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
  // The release that is tried now still names it for a terminal that has felti on its path.
  type(named.replace(/env "PATH=.PATH" felti/, "~/.local/bin/felti"));
  const seen = await look();
  NodeAssert.equal(seen.refused, false, seen.words);
  const { title, screenshotPath } = seen.page;
  NodeAssert.equal(title, "Seen by the agent");
  keep(screenshotPath, "page-the-agent-saw.png");
  // A bare server has none of the browser's libraries either. The command as install.md gives it
  // sees what the browser lacks only if it finds the home by itself.
  type("sudo apt-get remove --yes libnss3");
  const [, early] = /`(sudo [^`]+ browser setup)`/.exec(guide);
  NodeAssert.match(type(early), /This host is ready/);
  type("dpkg --status libnss3 | grep -q 'ok installed'");
  NodeAssert.equal(type("find ~/.felti -user root"), "", "it left files the person cannot change");

  step("Felti is removed the way install.md says: the port is free, the houses are in place");
  const kept = houses();
  NodeAssert.ok(Object.keys(kept).length, "there was no house");
  const [ours] = /^- \*\*A server:.*$/m.exec(guide);
  for (const [, text] of ours.matchAll(/`([^`]+)`/g)) console.log(`${text}\n${type(text)}`);
  NodeAssert.ok(await free(new URL(origin).port), "somebody still listens on the port");
  const left = () => run("pgrep", "-fa", `${FELTI.folder}/runtime|try/agent.mjs`).said;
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
});
