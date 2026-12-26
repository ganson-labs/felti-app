// oxlint-disable t3code/no-global-process-runtime -- A plain Node program for a machine without this repository's packages.
/**
 * Installs Felti the way a person does, with the real line, from a release that exists only on this
 * computer: installs it, runs the line again while an agent works, repairs a broken Felti, and
 * presses Update. The agent is agent.mjs, which costs nothing. It works in the account it runs in, so
 * it is for a machine nobody lives on, such as one of GitHub's.
 *
 *   node try.mjs <folder with a folder per version> 0.2.0 [0.2.1]
 */
import * as NodeAssert from "node:assert/strict";
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeHttp from "node:http";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeSqlite from "node:sqlite";
import * as NodeTimersPromises from "node:timers/promises";

const sleep = (time) => NodeTimersPromises.setTimeout(time);
const [files, version, next] = process.argv.slice(2);
if (!process.env.CI)
  throw new Error("This installs Felti for real. Set CI=1 if that is fine here.");
const windows = process.platform === "win32";
const mac = process.platform === "darwin";
const home = NodeOS.homedir();
const site = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "felti-site-"));
const seen = NodePath.resolve("seen");
NodeFS.mkdirSync(seen, { recursive: true });

const asked = [];
const server = NodeHttp.createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, "http://x").pathname);
  asked.push(path);
  const file = path.startsWith("/files/")
    ? NodePath.join(files, path.slice("/files/".length))
    : NodePath.join(site, path);
  if (!NodeFS.existsSync(file) || NodeFS.statSync(file).isDirectory())
    return response.writeHead(404).end();
  response.writeHead(200, { "content-length": NodeFS.statSync(file).size });
  if (request.method === "HEAD") return response.end();
  NodeFS.createReadStream(file).pipe(response);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = `http://127.0.0.1:${server.address().port}`;
// `open` on a Mac starts a program without the terminal's variables.
if (mac) NodeChildProcess.spawnSync("launchctl", ["setenv", "FELTI_RELEASE_URL", address]);

function publish(which) {
  const { status } = NodeChildProcess.spawnSync(
    process.execPath,
    [
      NodePath.join(import.meta.dirname, "release.mjs"),
      NodePath.join(files, which),
      `${address}/files/${which}`,
      site,
    ],
    { stdio: "inherit" },
  );
  NodeAssert.equal(status, 0, "the release was not made");
}

/**
 * The line itself. The last word proves that the terminal is still there after it. `refuses` is
 * what it says when it changes nothing, `which` asks for a version, `language` is the system's.
 */
async function line({ says, refuses, which = "", language = "en-US" } = {}) {
  const [program, ...args] = windows
    ? [
        "powershell",
        "-NoProfile",
        "-Command",
        `[Console]::OutputEncoding = [Text.Encoding]::UTF8
         [Threading.Thread]::CurrentThread.CurrentUICulture = '${language}'
         try { irm ${address}/install.ps1 | iex; $code = 0 } catch { "$_"; $code = 1 }
         'still here'; exit $code`,
      ]
    : ["sh", "-c", `curl -fsSL ${address}/install.sh | sh; code=$?; echo still here; exit $code`];
  const child = NodeChildProcess.spawn(program, args, {
    env: {
      ...process.env,
      FELTI_RELEASE_URL: address,
      FELTI_VERSION: which,
      ...(mac ? {} : { LC_ALL: language.replace("-", "_") + ".UTF-8" }),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let said = "";
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (chunk) => {
      said += chunk;
      process.stdout.write(chunk);
    });
  // Not `close`: a Felti that inherited the pipes would keep them open.
  const code = await new Promise((resolve) => child.once("exit", resolve));
  await sleep(500);
  NodeAssert.match(said, /still here/, "the line took the terminal with it");
  NodeAssert.match(said, refuses ?? says ?? /Felti is open/);
  NodeAssert.equal(code, refuses ? 1 : 0, "what an agent takes for the outcome");
  return said;
}

const alive = (pid) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};
const userdata = NodePath.join(home, ".felti", "userdata");
const state = () => {
  try {
    return JSON.parse(NodeFS.readFileSync(NodePath.join(userdata, "server-runtime.json"), "utf8"));
  } catch {
    return undefined;
  }
};
/** How many changes of its shape the database has been through. */
function changes() {
  const path = NodePath.join(userdata, "statev2.sqlite");
  const db = new NodeSqlite.DatabaseSync(path, { readOnly: true });
  try {
    const of = (table) => db.prepare(`SELECT COUNT(*) AS steps FROM ${table}`).get().steps;
    return of("effect_sql_migrations") + of("felti_sql_migrations");
  } finally {
    db.close();
  }
}
async function until(what, look, seconds = 120) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(500)) {
    const found = await look();
    if (found) return found;
  }
  throw new Error(`Waited ${seconds} s for ${what}.`);
}
const answers = (which) =>
  until(`Felti ${which} to answer`, async () => {
    const now = state();
    // The record of the one before stays until the next one has started.
    if (now?.serverVersion !== which || !alive(now.pid)) return;
    return (await fetch(now.origin).catch(() => undefined))?.ok && now;
  });

/** The whole screen, as the person sees it, with any window of the system over Felti. */
async function photograph(name, wait = 12) {
  // The opening scene plays first; what the person chooses from comes after it.
  await sleep(wait * 1000);
  const file = NodePath.join(seen, `${name}.png`);
  const [program, ...args] = windows
    ? [
        "powershell",
        "-NoProfile",
        "-Command",
        `Add-Type -AssemblyName System.Windows.Forms, System.Drawing
         $b = [Windows.Forms.SystemInformation]::VirtualScreen
         $i = New-Object Drawing.Bitmap $b.Width, $b.Height
         [Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size)
         $i.Save('${file}')`,
      ]
    : mac
      ? ["screencapture", "-x", file]
      : ["import", "-window", "root", file];
  NodeChildProcess.spawnSync(program, args, { stdio: "inherit" });
}

const programs = {
  win32: () => NodePath.join(process.env.LOCALAPPDATA, "Programs", "felti", "Felti.exe"),
  darwin: () => "/Applications/Felti.app/Contents/MacOS/Felti",
  linux: () => NodePath.join(home, ".felti", "app", "Felti.AppImage"),
};

/** Where the running Felti keeps its files. An AppImage shows them only while it is open. */
function resources(pid) {
  if (mac) return "/Applications/Felti.app/Contents/Resources";
  const program = windows ? programs.win32() : NodeFS.readlinkSync(`/proc/${pid}/exe`);
  return NodePath.join(NodePath.dirname(program), "resources");
}

async function quit() {
  const { pid } = state();
  if (windows) NodeChildProcess.spawnSync("taskkill", ["/IM", "Felti.exe", "/F"]);
  else {
    const folder = mac ? "Library/Application Support/felti" : ".config/felti";
    const lock = NodeFS.readlinkSync(NodePath.join(home, folder, "SingletonLock"));
    process.kill(Number(lock.split("-").at(-1)));
  }
  await until("Felti to close", () => !alive(pid));
}

/** Opens Felti so that this program can use its window, and answers with the ways to do that. */
async function openWindow() {
  const child = NodeChildProcess.spawn(
    programs[process.platform](),
    ["--remote-debugging-port=9333"],
    {
      detached: true,
      stdio: "ignore",
      env: {
        ...process.env,
        FELTI_RELEASE_URL: address,
        FELTI_DEFAULT_PROVIDER: "recorder",
        FELTI_DEFAULT_MODEL: "recorder",
      },
    },
  );
  child.unref();
  const page = await until("Felti's window", async () => {
    const pages = await fetch("http://127.0.0.1:9333/json/list")
      .then((response) => response.json())
      .catch(() => []);
    return pages.find((page) => page.type === "page" && /^felti|^http/.test(page.url));
  });
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => socket.addEventListener("open", resolve, { once: true }));
  let id = 0;
  const send = (method, params) =>
    new Promise((resolve, reject) => {
      const mine = ++id;
      const gone = () =>
        reject(new Error(`Felti's window went away during ${params.expression ?? method}`));
      if (socket.readyState !== WebSocket.OPEN) return gone();
      socket.addEventListener("close", gone, { once: true });
      socket.addEventListener("message", function hear({ data }) {
        const { id: theirs, result, error } = JSON.parse(data);
        if (theirs !== mine) return;
        socket.removeEventListener("message", hear);
        socket.removeEventListener("close", gone);
        const wrong = error ?? result.exceptionDetails;
        if (wrong) reject(new Error(JSON.stringify(wrong)));
        else resolve(result.result?.value);
      });
      socket.send(JSON.stringify({ id: mine, method, params }));
    });
  const ask = (expression) =>
    send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  const press = (name) =>
    until(`the button ${name}`, () =>
      ask(`(() => {
        const named = (it) => (it.getAttribute("aria-label") ?? it.textContent).trim();
        const button = [...document.querySelectorAll("button")].find((it) => ${name}.test(named(it)));
        if (!button || button.disabled) return false;
        button.click();
        return true;
      })()`),
    );
  /** Whether the text stands alone, as an answer does and the message that asked for it does not. */
  const says = (text) =>
    ask(`[...document.querySelectorAll("p")].some((it) => it.textContent.trim() === "${text}")`);
  const editor = `document.querySelector('[data-testid="composer-editor"]')`;
  async function tell(text) {
    await until("the place to write", () => ask(`${editor}?.offsetParent != null`));
    await ask(`${editor}.focus()`);
    await send("Input.insertText", { text });
    await until("the text", () => ask(`${editor}.textContent.includes("${text}")`));
    // Sending is closed for a moment after an agent appears. What was sent leaves the field.
    await until("the message to go", () =>
      ask(`(() => {
        if (!${editor}.textContent.trim()) return true;
        document.querySelector('button[type="submit"]:not(:disabled)')?.click();
        return false;
      })()`),
    );
  }
  return { ask, press, says, tell };
}

/** What agent.mjs was told. */
const received = NodePath.join(site, "..", `felti-received-${process.pid}.jsonl`);
const told = (text) => () =>
  NodeFS.existsSync(received) && NodeFS.readFileSync(received, "utf8").includes(text);
function bringAgent() {
  const path = NodePath.join(userdata, "settings.json");
  const settings = NodeFS.existsSync(path) ? JSON.parse(NodeFS.readFileSync(path, "utf8")) : {};
  const recorder = NodePath.join(import.meta.dirname, "agent.mjs");
  settings.providerInstances = {
    ...settings.providerInstances,
    recorder: {
      driver: "acpRegistry",
      displayName: "Recorder",
      config: {
        source: "local",
        commandPath: process.execPath,
        commandArgs: [recorder, received],
      },
    },
  };
  NodeFS.writeFileSync(path, JSON.stringify(settings));
}

/** On Windows: the window of Felti that a person sees, or nothing, and what to do with it. */
function windowOfFelti(what) {
  const find = "(Get-Process Felti -ErrorAction Ignore | Where-Object MainWindowHandle -ne 0)";
  const all = ["-NoProfile", "-Command", `${find}${what || ".MainWindowHandle"}`];
  return NodeChildProcess.spawnSync("powershell", all, { encoding: "utf8" }).stdout.trim();
}

const step = (what) => console.log(`\n== ${what}`);
try {
  step(`A machine without Felti: the line installs and opens ${version}`);
  publish(version);
  const started = Date.now();
  await line();
  const first = await answers(version);
  console.log(`Open after ${Math.round((Date.now() - started) / 1000)} s.`);
  await photograph("installed");
  const feltis = NodePath.join(resources(first.pid), "packs", "feltis");
  const others = NodeFS.readdirSync(feltis, { withFileTypes: true }).filter(
    (item) => item.isDirectory() && ![".custom", "tosya"].includes(item.name),
  );
  // Everybody can read the log, so it does not say who.
  NodeAssert.equal(others.length, 0, "agents that do not come with a release are in it");

  step("The line runs again while an agent works: the answer arrives");
  await quit();
  bringAgent();
  const window = await openWindow();
  const open = await answers(version);
  await window.press("/^(Tosya|Тося)$/");
  await window.press("/^(Meet|Познакомиться)$/");
  await window.tell("do: run 45");
  await until("the agent to start", told("do: run 45"));
  // As the cross in its corner does. The page's own window.close() would not ask Felti first, and a
  // Mac and a Linux without a desktop have no such way in from outside.
  if (windows) {
    NodeAssert.equal(
      windowOfFelti(".CloseMainWindow()"),
      "True",
      "the window did not take the click",
    );
    await until("the window to go", () => windowOfFelti("") === "");
  }
  await line({ says: /already installed and open/ });
  if (windows) await until("the window to come back", () => windowOfFelti("") !== "");
  NodeAssert.equal(await window.says("Finished."), false, "the agent was done before the line");
  await until("the answer", () => window.says("Finished."));
  NodeAssert.deepEqual(state(), open, "the line closed the Felti that was open");
  await photograph("answered", 1);

  const sums = NodePath.join(site, "SHA256SUMS");
  /** Runs the line while the release has a file that is not the one its list names. */
  async function damaged() {
    const good = NodeFS.readFileSync(sums, "utf8");
    NodeFS.writeFileSync(sums, good.replace(/^[0-9a-f]{8}/gm, "00000000"));
    await line({ refuses: /Nothing was changed/ });
    // A Mac's language is not a matter of the terminal.
    if (!mac) await line({ refuses: /Ничего не изменилось/, language: "ru-RU" });
    NodeFS.writeFileSync(sums, good);
  }

  if (next) {
    step("A newer one that did not arrive whole leaves the open Felti alone");
    publish(next);
    await damaged();
    NodeAssert.deepEqual(state(), open, "the open Felti was touched");

    step(`Update to ${next} while an agent works`);
    await window.tell("do: run 600");
    await until("the agent to start", told("do: run 600"));
    const offered = await until("the update to be offered", async () => {
      await window.ask("desktopBridge.checkForUpdate().then(() => true)");
      const now = await window.ask("desktopBridge.getUpdateState()");
      return now.availableVersion === next && now;
    });
    console.log(`Offered: ${offered.availableVersion}`);
    await window.ask("desktopBridge.downloadUpdate().then(() => true)");
    const loaded = await window.ask("desktopBridge.getUpdateState()");
    NodeAssert.equal(loaded.downloadedVersion, next, JSON.stringify(loaded));
    const before = changes();
    // The window goes away with the old Felti, so there may be no answer.
    void window
      .ask(`desktopBridge.installUpdate(${JSON.stringify(next)}).then(() => true)`)
      .catch(() => {});
    await answers(next);
    // Two builds of the same sources change nothing, and then there is nothing to go back to.
    const copy = NodePath.join(userdata, "runtime", "db-backup", "before-last-update", "database");
    if (changes() > before) NodeAssert.ok(NodeFS.existsSync(copy), "no copy of the database");
    console.log(`The database: ${before} changes before, ${changes()} now`);
    // The agent is told once to go on, and nobody gives it the same task again.
    const goOn = "Continue where you left off";
    await until("the agent to go on", told(goOn));
    await photograph("updated");
    const heard = NodeFS.readFileSync(received, "utf8");
    for (const words of [goOn, "do: run 600"])
      NodeAssert.equal(heard.split(words).length - 1, 1, `the agent heard: ${words}`);
    await quit();
    const after = await openWindow();
    await answers(next);
    await until("the conversation from before", () => after.says("Finished."));
    await after.tell("do: say Still here");
    await until("an answer after the update", () => after.says("Still here"));
    await photograph("answered-after-the-update", 1);
    const alarm = await after.ask("/Cancelled because/.test(document.body.textContent)");
    NodeAssert.equal(alarm, false, "an alarm about work that went on");

    step(`The line for ${version} while ${next} is open`);
    await line({ which: version });
    await answers(version);
    publish(version);
  }

  step("Felti is closed and broken: a damaged file changes nothing, a whole one repairs it");
  const { pid } = await answers(version);
  const program = mac || windows ? NodePath.join(resources(pid), "app.asar") : programs.linux();
  await quit();
  NodeFS.writeFileSync(program, "broken");
  await damaged();
  NodeAssert.equal(NodeFS.readFileSync(program, "utf8"), "broken");
  await line();
  await answers(version);
  console.log("\nEverything passed.");
} catch (error) {
  await photograph("failed");
  console.log(`\nAsked of the release: ${[...new Set(asked)].join(" ")}`);
  const logs = NodePath.join(userdata, "logs");
  if (NodeFS.existsSync(logs))
    NodeFS.cpSync(logs, NodePath.join(seen, "logs"), { recursive: true });
  console.error(error);
  process.exit(1);
}
process.exit(0);
