/**
 * Installs Felti the way a person does, with the real line, from a release that exists only on this
 * computer: installs it, runs the line again while an agent works, repairs a broken Felti, and
 * presses Update. The agent is agent.mjs, which costs nothing. It works in the account it runs in, so
 * it is for a machine nobody lives on, such as one of GitHub's.
 *
 *   node try.mjs <folder with a folder per version> 0.2.0 [0.2.2]
 */
import * as NodeAssert from "node:assert/strict";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import {
  answers,
  bringAgent,
  browserWithoutAWindow,
  changes,
  databaseFromBefore,
  FELTI,
  letIn,
  line,
  mac,
  onlyPublished,
  openWindow,
  photograph,
  publish,
  quit,
  received,
  resources,
  site,
  state,
  step,
  told,
  trial,
  until,
  userdata,
  windowOfFelti,
  windows,
} from "./computer.mjs";

const [files, version, next] = process.argv.slice(2);
await trial(async () => {
  step(`A machine without Felti: the line installs and opens ${version}`);
  publish(files, version);
  const started = Date.now();
  await line();
  const first = await answers(version);
  console.log(`Open after ${Math.round((Date.now() - started) / 1000)} s.`);
  await photograph("installed");
  onlyPublished(NodePath.join(resources(first.pid), "packs"));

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
    publish(files, next);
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
    const copy = NodePath.join(
      userdata(),
      "runtime",
      "db-backup",
      "before-last-update",
      "database",
    );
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

    step("The agent's page opens from the installed Felti in the browser of this computer");
    browserWithoutAWindow();
    const devices = letIn();
    await after.click("[data-felti-workshop]");
    await after.click("[data-felti-open-miniapp]");
    await until("a browser to be let in", () => letIn() > devices);
    // The picture shows whether it is the agent's page that the browser came to.
    await photograph("the-agents-page-in-a-browser");
    NodeAssert.equal(letIn(), devices + 1, "one look let in more than one browser");

    const changed = changes() > before;
    step(`The line for ${version} while ${next} is ${changed ? "closed" : "open"}`);
    if (changed) {
      await quit();
      databaseFromBefore();
    }
    await line({ which: version });
    await answers(version);
    publish(files, version);
  }

  step("Felti is closed and broken: a damaged file changes nothing, a whole one repairs it");
  const { pid } = await answers(version);
  const program = mac || windows ? NodePath.join(resources(pid), "app.asar") : FELTI.program;
  await quit();
  NodeFS.writeFileSync(program, "broken");
  await damaged();
  NodeAssert.equal(NodeFS.readFileSync(program, "utf8"), "broken");
  await line();
  await answers(version);
});
