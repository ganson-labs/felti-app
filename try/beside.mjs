/**
 * Felti beside a real T3 Code on one computer, in the order given: both work at once, each has its own
 * folder, port, links, command and place in the system, and whichever is removed takes nothing of the
 * other's with it.
 *
 *   node beside.mjs <folder with a folder per version> <T3 Code's own file> t3|felti 0.2.0 0.2.2
 */
import * as NodeAssert from "node:assert/strict";
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import {
  answers,
  bringAgent,
  command,
  FELTI,
  home,
  line,
  mac,
  meet,
  photograph,
  profile,
  publish,
  quit,
  received,
  running,
  state,
  step,
  trial,
  until,
  windows,
} from "./computer.mjs";

const [files, theirs, first, version, next] = process.argv.slice(2);
const theirVersion = /\d+\.\d+\.\d+/.exec(theirs)[0];
const run = (program, ...args) => {
  const { stdout, stderr } = NodeChildProcess.spawnSync(program, args, { encoding: "utf8" });
  return `${stdout ?? ""}${stderr ?? ""}`.replaceAll("\r", "").trim();
};
const shell = (text) => run("powershell", "-NoProfile", "-Command", text);

const T3 = {
  name: "T3 Code",
  command: "t3",
  scheme: "t3code",
  folder: NodePath.join(home, ".t3"),
  profile: "t3code-v2",
  program: undefined,
};

/** Installs T3 Code the way its own page says, from the file its makers published. */
function installT3() {
  if (windows) {
    NodeChildProcess.spawnSync(theirs, ["/S"], { stdio: "inherit" });
    T3.program = shell(
      `(Get-ItemProperty HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\* |
         Where-Object DisplayName -like 'T3 Code*').DisplayIcon -replace ',\\d+$'`,
    );
  } else if (mac) {
    const apps = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3-"));
    run("ditto", "-x", "-k", theirs, apps);
    const [app] = NodeFS.readdirSync(apps).filter((name) => name.endsWith(".app"));
    run("ditto", NodePath.join(apps, app), NodePath.join("/Applications", app));
    const bin = NodePath.join("/Applications", app, "Contents/MacOS");
    T3.program = NodePath.join(bin, NodeFS.readdirSync(bin)[0]);
  } else {
    T3.program = NodePath.join(home, "Applications", "T3-Code-x86_64.AppImage");
    NodeFS.mkdirSync(NodePath.dirname(T3.program), { recursive: true });
    NodeFS.copyFileSync(theirs, T3.program);
    NodeFS.chmodSync(T3.program, 0o755);
  }
  console.log(`T3 Code ${theirVersion}: ${T3.program}`);
}
/** A project with a conversation in it, begun and continued from the terminal. */
async function theirConversation() {
  bringAgent(T3);
  await opened(T3, theirVersion);
  const project = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "project-"));
  await command(T3, "project", "add", project);
  const agent = ["--provider", "recorder", "--model", "default"];
  // It has only just opened and may not know yet which models the agent offers.
  const started = await until("T3 Code to learn the agent's models", () =>
    command(T3, "thread", "start", project, "do: say Kept by T3", ...agent).catch((error) => {
      if (!/is not advertised by provider/.test(error.message)) throw error;
    }),
  );
  const id = started.trim().split(/\s+/).at(-1);
  const conversation = {
    begin: (text) => command(T3, "thread", "send", id, text),
    // What was asked is left out: only an answer counts.
    says: async (text) =>
      (await command(T3, "thread", "show", id, "--messages", "50"))
        .replaceAll(/do: \w+ .*/g, "")
        .includes(text),
    kept: () => until("the conversation in T3 Code", () => conversation.says("Kept by T3"), 60),
  };
  await conversation.kept();
  return conversation;
}
const bundle = (app) => app.program.replace(/\/Contents\/.*/, "");
function open(app) {
  if (mac) return void NodeChildProcess.spawnSync("open", [bundle(app)]);
  NodeChildProcess.spawn(app.program, [], { detached: true, stdio: "ignore" }).unref();
}
/** Removes a program as a person does: in the list of programs, or into the bin. */
async function remove(app) {
  if (windows) {
    const said = shell(
      `$it = Get-ItemProperty HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\* | Where-Object DisplayName -like '${app.name}*'
       $it.QuietUninstallString; cmd /c $it.QuietUninstallString`,
    );
    console.log(said);
    // The uninstaller goes on after its command has returned, and leaves the list of programs last.
    await until(
      `${app.name} to be gone`,
      () => !NodeFS.existsSync(app.program) && !records(app).programs,
    );
  } else NodeFS.rmSync(mac ? bundle(app) : app.program, { recursive: true });
  if (app !== FELTI || windows) return;
  // The rest is what install.md tells an agent to run.
  const told = NodeFS.readFileSync(new URL("install.md", import.meta.url), "utf8");
  const [ours] = /rm [^`]+/.exec(told.slice(told.indexOf(mac ? "- **Mac:" : "- **Linux:")));
  console.log(ours, run("sh", "-c", ours));
}

/** What each of the two has written into the system, by its name. */
function records(app) {
  const mine = (text) =>
    text.split("\n").filter((row) => (app === T3 ? /t3/i : /felti/i).test(row));
  if (windows)
    return {
      links: shell(
        `(Get-ItemProperty 'HKCU:\\Software\\Classes\\${app.scheme}\\shell\\open\\command' -ErrorAction Ignore).'(default)'`,
      ),
      programs: shell(
        `Get-ItemProperty HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\* | Where-Object DisplayName -like '${app.name}*' | ForEach-Object { $_.DisplayName + ' ' + $_.UninstallString }`,
      ),
      login: mine(
        shell(
          `(Get-Item HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run) | ForEach-Object { $key = $_; $_.Property | ForEach-Object { $_ + ' = ' + $key.GetValue($_) } }`,
        ),
      ),
      path: mine(
        shell(`[Environment]::GetEnvironmentVariable('Path', 'User')`).replaceAll(";", "\n"),
      ),
      menu: mine(
        shell(
          `Get-ChildItem "$env:APPDATA\\Microsoft\\Windows\\Start Menu", "$HOME\\Desktop" -Recurse -Filter *.lnk | ForEach-Object FullName`,
        ),
      ),
    };
  const startup = [".zshrc", ".zprofile", ".bashrc", ".bash_profile", ".profile"].flatMap(
    (name) => {
      const path = NodePath.join(home, name);
      return NodeFS.existsSync(path) ? mine(NodeFS.readFileSync(path, "utf8")) : [];
    },
  );
  const bin = mine(run("ls", "-l", NodePath.join(home, ".local/bin")));
  if (mac)
    return {
      links: run(
        "osascript",
        "-l",
        "JavaScript",
        "-e",
        `ObjC.import("AppKit"); const url = $.NSWorkspace.sharedWorkspace.URLForApplicationToOpenURL($.NSURL.URLWithString("${app.scheme}://x")); url.isNil() ? "" : url.path.js`,
      ),
      login: mine(run("sudo", "sfltool", "dumpbtm")).filter((row) => /URL|Identifier/.test(row)),
      startup,
      bin,
    };
  return {
    links: run("xdg-mime", "query", "default", `x-scheme-handler/${app.scheme}`),
    login: mine(run("grep", "-r", "^Exec", NodePath.join(home, ".config/autostart"))),
    menu: mine(run("grep", "-r", "^Exec", NodePath.join(home, ".local/share/applications"))),
    startup,
    bin,
  };
}

/** Every file of a program and of its person, and what the system knows of it. */
function everything(app) {
  const found = {};
  const places = [
    app.folder,
    profile(app),
    mac ? bundle(app) : windows ? NodePath.dirname(app.program) : app.program,
    // T3 Code's caches. Felti has no reason to be in them.
    ...(app === T3
      ? [
          NodePath.join(home, ".cache/t3code"),
          NodePath.join(NodeOS.tmpdir(), "t3code"),
          NodePath.join(profile(app), "../t3code-backend-recovery"),
        ]
      : []),
  ];
  const look = (path) => {
    const stat = NodeFS.lstatSync(path, { throwIfNoEntry: false });
    if (!stat) return;
    if (stat.isDirectory())
      for (const name of NodeFS.readdirSync(path)) look(NodePath.join(path, name));
    else
      found[path] = stat.isSymbolicLink()
        ? NodeFS.readlinkSync(path)
        : stat.isFile()
          ? NodeCrypto.createHash("sha256").update(NodeFS.readFileSync(path)).digest("hex")
          : "special";
  };
  places.forEach(look);
  for (const [name, value] of Object.entries(records(app)))
    found[`system: ${name}`] = String(value);
  return found;
}
const inTheirCache = new Set();
/** Everything of a program is byte for byte what it was. */
function untouched(app, before) {
  const now = everything(app);
  const different = [...new Set([...Object.keys(before), ...Object.keys(now)])].filter(
    (name) => before[name] !== now[name],
  );
  // The first drafts of 0.2.0 and 0.2.1 kept their cache in T3 Code's folder. Told at the very end, so
  // that such a draft can still go through everything else.
  const cached = (name) => /t3code.compile-cache/.test(name);
  different.filter(cached).forEach((name) => inTheirCache.add(name));
  const changed = different.filter((name) => !cached(name));
  for (const name of changed)
    console.log(
      `changed: ${name}${name.startsWith("system") ? `\n  ${before[name]}\n  ${now[name]}` : ""}`,
    );
  console.log(`${app.name}: ${Object.keys(before).length} files and records compared`);
  NodeAssert.deepEqual(changed, [], `${app.name} was changed`);
}
/** Closed for good: what a program writes on its way out is written. */
async function closed(app) {
  if (running(app)) await quit(app);
  let last;
  await until(`${app.name} to come to rest`, async () => {
    let now;
    try {
      now = JSON.stringify(everything(app));
    } catch (error) {
      // Windows still holds a file, or it has just gone.
      if (!["EBUSY", "EPERM", "ENOENT"].includes(error.code)) throw error;
    }
    if (!now) return false;
    const rest = now === last;
    last = now;
    return rest;
  });
  return everything(app);
}
async function opened(app, which) {
  open(app);
  return answers(which, app);
}
/** The one is asked and answers, and so does the other, at the same time. */
async function bothWork(conversations, name) {
  await Promise.all(conversations.map((it) => it.begin(`do: say Together ${name}`)));
  await Promise.all(
    conversations.map((it) => until("the answer", () => it.says(`Together ${name}`))),
  );
  const [ours, their] = [state(FELTI), state(T3)];
  console.log(
    `Felti: ${ours.origin}, process ${ours.pid}. T3 Code: ${their.origin}, ${their.pid}.`,
  );
  NodeAssert.notEqual(ours.origin, their.origin);
  NodeAssert.notEqual(ours.pid, their.pid);
  await photograph(`both-${name}`);
}
/** A link opens the program it belongs to and leaves the other one closed. */
async function links() {
  for (const [app, other] of [
    [T3, FELTI],
    [FELTI, T3],
  ]) {
    const link = `${app.scheme}://app/`;
    if (windows) shell(`Start-Process '${link}'`);
    else if (mac) run("open", link);
    else {
      // As a browser on Ubuntu does. The log says what the system made of it.
      const env = { ...process.env, XDG_CURRENT_DESKTOP: "GNOME" };
      const options = { detached: true, stdio: ["ignore", "inherit", "inherit"], env };
      NodeChildProcess.spawn("sh", ["-xc", `xdg-open '${link}'`], options).unref();
    }
    await until(`${link} to open ${app.name}`, () => running(app));
    await answers(state(app).serverVersion, app);
    NodeAssert.equal(running(other), false, `${link} opened ${other.name} too`);
    await quit(app);
  }
}
await trial(async () => {
  publish(files, version);
  if (first === "t3") {
    step("T3 Code is here first, with a conversation");
    installT3();
    const theirTalk = await theirConversation();
    // Whatever its agent runs, for example our line, gets these.
    const env = JSON.parse(NodeFS.readFileSync(`${received}.env`, "utf8"));
    console.log(
      `T3 Code gives its agents: ${Object.keys(env).filter((name) => /T3|ELECTRON|APPIMAGE|APPDIR/.test(name))}`,
    );
    let before = await closed(T3);

    step("Felti is installed by the line that T3 Code's agent runs, and used");
    await line({ env });
    await answers(version);
    await quit();
    const ourTalk = await meet();
    await closed(FELTI);
    untouched(T3, before);
    console.log(records(T3), records(FELTI));

    step("Links, then both at once");
    await links();
    await opened(T3, theirVersion);
    await ourTalk.reopen();
    await bothWork([ourTalk, theirTalk], "t3-first");

    step(`Felti is updated to ${next} while T3 Code's agent works`);
    const open = state(T3);
    await theirTalk.begin("do: run 100");
    publish(files, next);
    await line();
    await answers(next);
    NodeAssert.deepEqual(state(T3), open, "T3 Code was closed");
    await until("T3 Code's answer", () => theirTalk.says("Finished."));

    step("Felti is removed");
    // Felti first: while open, it has a record of its own next to T3 Code's.
    await closed(FELTI);
    before = await closed(T3);
    await remove(FELTI);
    untouched(T3, before);
    const { links: link, ...left } = records(FELTI);
    console.log("Left of Felti:", link, left);
    if (windows) NodeAssert.equal(link, "", "felti:// still opens the removed program");
    // A Mac keeps its line in the login items.
    if (!mac) NodeAssert.equal(Object.values(left).flat().join(""), "");
    await opened(T3, theirVersion);
    await theirTalk.kept();
    await theirTalk.begin("do: say Still here");
    await until("T3 Code to answer", () => theirTalk.says("Still here"));
    await photograph("t3-after-felti");
  } else {
    step("Felti is here first, with a conversation");
    await line();
    await answers(version);
    await quit();
    const ourTalk = await meet();
    let before = await closed(FELTI);

    step("T3 Code is installed and used");
    installT3();
    const theirTalk = await theirConversation();
    await closed(T3);
    untouched(FELTI, before);
    console.log(records(T3), records(FELTI));

    step("Links, then both at once");
    await links();
    await ourTalk.reopen();
    await opened(T3, theirVersion);
    await bothWork([ourTalk, theirTalk], "felti-first");

    step("T3 Code is removed with everything it had");
    before = await closed(FELTI);
    await closed(T3);
    await remove(T3);
    for (const folder of [T3.folder, profile(T3)])
      NodeFS.rmSync(folder, { recursive: true, force: true });
    untouched(FELTI, before);
    await line({ says: /already installed and open/ });
    await answers(version);
    await ourTalk.reopen();
    await ourTalk.begin("do: say Still here");
    await until("Felti to answer", () => ourTalk.says("Still here"));
    await photograph("felti-after-t3");
  }
  step("Nothing of Felti is in T3 Code's cache");
  NodeAssert.deepEqual([...inTheirCache], []);
});
