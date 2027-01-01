// oxlint-disable t3code/no-global-process-runtime -- A plain Node program for a machine without this repository's packages.
/**
 * What the trials do on a computer: a release that exists only here, the line itself, and the ways to
 * look at a program and at its window. It installs for real, so it is for a machine nobody lives on.
 */
import * as NodeAssert from "node:assert/strict";
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeHttp from "node:http";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeSqlite from "node:sqlite";
import * as NodeTimersPromises from "node:timers/promises";

export const sleep = (time) => NodeTimersPromises.setTimeout(time);
if (!process.env.CI)
  throw new Error("This installs Felti for real. Set CI=1 if that is fine here.");
export const windows = process.platform === "win32";
export const mac = process.platform === "darwin";
export const home = NodeOS.homedir();
export const site = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "felti-site-"));
const seen = NodePath.resolve("seen");
NodeFS.mkdirSync(seen, { recursive: true });

/** Puts a file beside the pictures. */
export const keep = (file, name) => NodeFS.copyFileSync(file, NodePath.join(seen, name));

/** Every path the release was asked for. */
export const asked = [];
let files;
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
export const address = `http://127.0.0.1:${server.address().port}`;
// `open` on a Mac starts a program without the terminal's variables.
if (mac) NodeChildProcess.spawnSync("launchctl", ["setenv", "FELTI_RELEASE_URL", address]);

/** From now on the line and the Update button find this version. `from` holds a folder for each. */
export function publish(from, which) {
  files = from;
  // A second build that only stands in for the next release has no notes yet.
  const notes = NodePath.join(import.meta.dirname, "notes.md");
  if (!NodeFS.readFileSync(notes, "utf8").split(/\r?\n/).includes(`## ${which}`))
    NodeFS.appendFileSync(
      notes,
      `\n## ${which}\n\n**A trial.** Nobody gets it.\n\n---\n\n**Проба.** Её никто не получит.\n`,
    );
  const { status } = NodeChildProcess.spawnSync(
    process.execPath,
    [
      NodePath.join(import.meta.dirname, "release.mjs"),
      NodePath.join(files, which),
      `${address}/files/${which}`,
      site,
      // Only this system's files are here, and an earlier version may not have all of them.
      "--part",
    ],
    { stdio: "inherit" },
  );
  NodeAssert.equal(status, 0, "the release was not made");
}

/**
 * The line itself. The last word proves that the terminal is still there after it. `refuses` is
 * what it says when it changes nothing, `which` asks for a version, `language` is the system's.
 * `through` is the command that brings a person to the computer, where they do not sit at it.
 */
export async function line({
  says,
  refuses,
  which = "",
  language = "en-US",
  env,
  through = [],
} = {}) {
  const settings = {
    ...env,
    FELTI_RELEASE_URL: address,
    FELTI_VERSION: which,
    ...(mac ? {} : { LC_ALL: language.replace("-", "_") + ".UTF-8" }),
  };
  const typed = windows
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
  const [program, ...args] = through.length
    ? [...through, "env", ...Object.entries(settings).map((pair) => pair.join("=")), ...typed]
    : typed;
  const child = NodeChildProcess.spawn(program, args, {
    env: { ...process.env, ...settings },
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

export const alive = (pid) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};
const local = (...parts) => NodePath.join(process.env.LOCALAPPDATA ?? "", ...parts);
/** How each of the two programs is found on this computer. T3 Code's own file is known once it is there. */
export const FELTI = {
  name: "Felti",
  command: "felti",
  scheme: "felti",
  folder: NodePath.join(home, ".felti"),
  profile: "felti",
  program: windows
    ? local("Programs", "felti", "Felti.exe")
    : mac
      ? "/Applications/Felti.app/Contents/MacOS/Felti"
      : NodePath.join(home, ".felti", "app", "Felti.AppImage"),
};
export const userdata = (app = FELTI) => NodePath.join(app.folder, "userdata");
/** Where the system keeps what the window of a program remembers. */
export const profile = (app) =>
  windows
    ? NodePath.join(process.env.APPDATA, app.profile)
    : NodePath.join(home, mac ? "Library/Application Support" : ".config", app.profile);
export const state = (app = FELTI) => {
  try {
    return JSON.parse(
      NodeFS.readFileSync(NodePath.join(userdata(app), "server-runtime.json"), "utf8"),
    );
  } catch {
    return undefined;
  }
};
/** Windows only: whether a process of the program is left, by the name of its file. */
function present(app) {
  const image = NodePath.basename(app.program ?? "");
  const list = ["/FI", `IMAGENAME eq ${image}`, "/NH", "/FO", "CSV"];
  return NodeChildProcess.spawnSync("tasklist", list, { encoding: "utf8" }).stdout.includes(image);
}
/** A closed program leaves its number behind, and Windows soon gives that number to another one. */
export const running = (app = FELTI) =>
  alive(state(app)?.pid ?? 2 ** 30) && (!windows || present(app));
/** How many changes of its shape the database has been through. */
export function changes() {
  const path = NodePath.join(userdata(), "statev2.sqlite");
  const db = new NodeSqlite.DatabaseSync(path, { readOnly: true });
  try {
    const of = (table) => db.prepare(`SELECT COUNT(*) AS steps FROM ${table}`).get().steps;
    return of("effect_sql_migrations") + of("felti_sql_migrations");
  } finally {
    db.close();
  }
}
/**
 * Takes back the database from before the last update: an earlier Felti cannot read a newer one.
 * An update that leaves the database as it is makes no copy, and then the present one serves both.
 */
export function databaseFromBefore() {
  const kept = NodePath.join(userdata(), "runtime", "db-backup", "before-last-update");
  if (!NodeFS.existsSync(kept)) return;
  const database = NodePath.join(userdata(), "statev2.sqlite");
  for (const end of ["", "-wal", "-shm"]) {
    NodeFS.rmSync(database + end, { force: true });
    const copy = NodePath.join(kept, `database${end}`);
    if (NodeFS.existsSync(copy)) NodeFS.copyFileSync(copy, database + end);
  }
}
/**
 * On Linux a new Chrome shows Google's terms before any page, and a trial has no right to accept them.
 * Without a window it shows none, so that is how this computer opens its links.
 */
export function browserWithoutAWindow() {
  if (mac || windows) return;
  const folder = NodePath.join(NodeOS.homedir(), ".local/share/applications");
  const name = "browser-of-the-trial.desktop";
  const profile = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "browser-"));
  NodeFS.mkdirSync(folder, { recursive: true });
  NodeFS.writeFileSync(
    NodePath.join(folder, name),
    `[Desktop Entry]\nType=Application\nName=Browser\nExec=google-chrome --headless=new --remote-debugging-port=9444 --user-data-dir=${profile} %u\nMimeType=x-scheme-handler/http;x-scheme-handler/https;\n`,
  );
  const links = ["x-scheme-handler/http", "x-scheme-handler/https"];
  const { status } = NodeChildProcess.spawnSync("xdg-mime", ["default", name, ...links]);
  NodeAssert.equal(status, 0, "this computer did not take another browser");
}
/** How many windows, browsers and phones were let in so far. */
export function letIn() {
  const path = NodePath.join(userdata(), "statev2.sqlite");
  const db = new NodeSqlite.DatabaseSync(path, { readOnly: true });
  try {
    return db.prepare("SELECT COUNT(*) AS devices FROM auth_sessions").get().devices;
  } finally {
    db.close();
  }
}
export async function until(what, look, seconds = 120) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(500)) {
    const found = await look();
    if (found) return found;
  }
  throw new Error(`Waited ${seconds} s for ${what}.`);
}
export const answers = (which, app = FELTI, seconds = 120) =>
  until(
    `${app.name} ${which} to answer`,
    async () => {
      const now = state(app);
      // The record of the one before stays until the next one has started.
      if (now?.serverVersion !== which || !alive(now.pid)) return;
      return (await fetch(now.origin).catch(() => undefined))?.ok && now;
    },
    seconds,
  );

/** The whole screen, as the person sees it, with any window of the system over the app. */
export async function photograph(name, wait = 12) {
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

/** Where the running Felti keeps its files. An AppImage shows them only while it is open. */
export function resources(pid) {
  if (mac) return "/Applications/Felti.app/Contents/Resources";
  const program = windows ? FELTI.program : NodeFS.readlinkSync(`/proc/${pid}/exe`);
  return NodePath.join(NodePath.dirname(program), "resources");
}

/** An agent who does not come with a release must not be in one. The log is open, so it does not say who. */
export function onlyPublished(packs) {
  const others = NodeFS.readdirSync(NodePath.join(packs, "feltis"), { withFileTypes: true }).filter(
    (item) => item.isDirectory() && ![".custom", "tosya"].includes(item.name),
  );
  NodeAssert.equal(others.length, 0, "agents that do not come with a release are in it");
}

export async function quit(app = FELTI) {
  const { pid } = state(app);
  // The window outlives its server for a moment and tidies up.
  let window;
  if (windows)
    NodeChildProcess.spawnSync("taskkill", ["/IM", NodePath.basename(app.program ?? ""), "/F"]);
  else {
    const lock = NodeFS.readlinkSync(NodePath.join(profile(app), "SingletonLock"));
    window = Number(lock.split("-").at(-1));
    process.kill(window);
  }
  await until(`${app.name} to close`, () =>
    windows ? !present(app) : !alive(pid) && !alive(window),
  );
}

/** The command a person types in a terminal. Answers with what it printed. */
export async function command(app, ...args) {
  const file = NodePath.join(app.folder, "bin", app.command + (windows ? ".cmd" : ""));
  await until(`the command ${app.command}`, () => NodeFS.existsSync(file));
  const quoted = args.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg));
  const child = windows
    ? NodeChildProcess.spawn(`"${file}"`, quoted, { shell: true })
    : NodeChildProcess.spawn(file, args);
  child.stdin.end();
  let said = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (text) => (said += text));
  const code = await new Promise((resolve) => child.once("close", resolve));
  NodeAssert.equal(code, 0, `${app.command} ${args.join(" ")}: ${said}`);
  return said;
}
/** The window that was opened last. */
let shown;
/** The port it was asked through. */
let lastPort = 9333;
/**
 * Opens Felti so that this program can use its window, and answers with the ways to do that. With a
 * link it is a browser that opens it, for a Felti that has no window of its own. `more` are
 * variables for Felti itself.
 */
export async function openWindow(link, more = {}) {
  const settings = {
    ...more,
    FELTI_RELEASE_URL: address,
    FELTI_DEFAULT_PROVIDER: "recorder",
    FELTI_DEFAULT_MODEL: "recorder",
  };
  // Each window gets a port of its own. What a Felti starts inherits the port it listens on, and the
  // watch over an update (FeltiReturnWatch.ts) holds the former one for half a minute longer.
  const at = `http://127.0.0.1:${++lastPort}/json`;
  const port = `--remote-debugging-port=${lastPort}`;
  // On a Mac as a person does: a program started by its file gets a second icon in the Dock.
  const [program, ...args] = link
    ? [
        "google-chrome",
        "--headless=new",
        "--window-size=1440,900",
        `--user-data-dir=${NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "browser-"))}`,
        port,
        link,
      ]
    : mac
      ? [
          "open",
          FELTI.program.replace(/\/Contents\/.*/, ""),
          ...Object.entries(settings).flatMap(([name, value]) => ["--env", `${name}=${value}`]),
          "--args",
          port,
        ]
      : [FELTI.program, port];
  const child = NodeChildProcess.spawn(program, args, {
    detached: true,
    stdio: "ignore",
    env: { ...process.env, ...settings },
  });
  child.unref();
  const page = await until("Felti's window", async () => {
    const pages = await fetch(`${at}/list`)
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
        else resolve(result.result?.value ?? result.data);
      });
      socket.send(JSON.stringify({ id: mine, method, params }));
    });
  // A page that loads anew under the question has not answered it: whoever waits asks again.
  const unlessItLoads = (error) => {
    const loads =
      /navigated or closed|context was destroyed|Cannot find context|Not attached to an active page/;
    if (!loads.test(error.message)) throw error;
  };
  const ask = (expression) =>
    send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }).catch(
      unlessItLoads,
    );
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
  /** For a button whose words are not its own alone. */
  const click = (selector) =>
    until(`the button ${selector}`, () =>
      ask(`(() => {
        const button = document.querySelector('${selector}');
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
    // A Felti that was killed a moment after a message has it here again, as a draft: it is written over.
    await ask(`(${editor}.focus(), getSelection().selectAllChildren(${editor}))`);
    await send("Input.insertText", { text });
    await until("the text", () => ask(`${editor}.textContent.trim() === "${text}"`));
    // Sending is closed for a moment after an agent appears. What was sent leaves the field.
    await until("the message to go", () =>
      ask(`(() => {
        if (!${editor}.textContent.trim()) return true;
        document.querySelector('button[type="submit"]:not(:disabled)')?.click();
        return false;
      })()`),
    );
  }
  /** What the window itself shows, where there is no screen to photograph. */
  const picture = async (name) =>
    NodeFS.writeFileSync(
      NodePath.join(seen, `${name}.png`),
      Buffer.from(await send("Page.captureScreenshot", {}), "base64"),
    );
  shown = {
    ask,
    press,
    click,
    says,
    tell,
    picture,
    phone: (narrow) =>
      narrow
        ? send("Emulation.setDeviceMetricsOverride", {
            width: 390,
            height: 844,
            deviceScaleFactor: 1,
            mobile: true,
          })
        : send("Emulation.clearDeviceMetricsOverride", {}),
    // After an update the page loads anew by itself, perhaps at this very moment.
    reload: () => send("Page.reload", {}).catch(unlessItLoads),
    /** For a browser. Felti itself is closed with `quit`. */
    async close() {
      child.kill();
      const open = () => fetch(`${at}/version`).catch(() => undefined);
      await until("the browser to close", async () => !(await open()));
    },
  };
  return shown;
}

/** The first conversation of a Felti nobody has met yet, held in its own window. */
export async function meet(link) {
  bringAgent();
  let window = await openWindow(link);
  await window.press("/^(Tosya|Тося)$/");
  await window.press("/^(Meet|Познакомиться)$/");
  const conversation = {
    ask: (expression) => window.ask(expression),
    click: (selector) => window.click(selector),
    phone: (narrow) => window.phone(narrow),
    begin: (text) => window.tell(text),
    says: (text) => window.says(text),
    picture: (name) => window.picture(name),
    reload: () => window.reload(),
    close: () => window.close(),
    kept: () => until("the conversation in Felti", () => window.says("Kept by Felti"), 60),
    /** The line opens Felti as it is. For a look into its window it has to be opened once more. */
    async reopen() {
      if (running()) await quit();
      window = await openWindow();
      await conversation.kept();
    },
  };
  await conversation.begin("do: say Kept by Felti");
  await conversation.kept();
  return conversation;
}

/** What agent.mjs was told. */
export const received = NodePath.join(site, "..", `felti-received-${process.pid}.jsonl`);
export const told = (text) => () =>
  NodeFS.existsSync(received) && NodeFS.readFileSync(received, "utf8").includes(text);
export function bringAgent(app = FELTI) {
  const path = NodePath.join(userdata(app), "settings.json");
  NodeFS.mkdirSync(userdata(app), { recursive: true });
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
export function windowOfFelti(what) {
  const find = "(Get-Process Felti -ErrorAction Ignore | Where-Object MainWindowHandle -ne 0)";
  const all = ["-NoProfile", "-Command", `${find}${what || ".MainWindowHandle"}`];
  return NodeChildProcess.spawnSync("powershell", all, { encoding: "utf8" }).stdout.trim();
}

export const step = (what) => console.log(`\n== ${what}`);
/** Runs a trial to its end. What failed is photographed and leaves its logs. */
export async function trial(run) {
  try {
    await run();
    console.log("\nEverything passed.");
  } catch (error) {
    if (process.platform !== "linux" || process.env.DISPLAY) await photograph("failed");
    else await shown?.picture("failed").catch(() => {});
    console.log(`\nAsked of the release: ${[...new Set(asked)].join(" ")}`);
    const logs = NodePath.join(userdata(), "logs");
    if (NodeFS.existsSync(logs))
      NodeFS.cpSync(logs, NodePath.join(seen, "logs"), { recursive: true });
    console.error(error);
    process.exit(1);
  }
  process.exit(0);
}
