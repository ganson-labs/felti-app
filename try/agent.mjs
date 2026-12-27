/**
 * A free agent for the trials. It speaks ACP, keeps what it was told in a file, and answers
 * `do: run <seconds>` after that long and `do: say <text>` with the text. Beside that file it keeps
 * the variables it was started with, which whatever an agent runs has too, and the session each
 * order came in: an agent who lost its memory is given another one.
 */
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeFSP from "node:fs/promises";
import * as NodeReadline from "node:readline";
import * as NodeTimersPromises from "node:timers/promises";

NodeFS.writeFileSync(process.argv[2] + ".env", JSON.stringify(process.env));
const send = (frame) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...frame }) + "\n");
const models = {
  currentModelId: "recorder",
  availableModels: [{ modelId: "recorder", name: "Recorder" }],
};

async function answer({ sessionId, prompt }) {
  const told = prompt.map((block) => block.text ?? "").join("\n");
  await NodeFSP.appendFile(process.argv[2], told + "\n");
  const [, what, rest] = [...told.matchAll(/^do: (run|say) (.+)$/gm)].at(-1) ?? [];
  await NodeFSP.appendFile(process.argv[2] + ".sessions", `${sessionId} ${rest}\n`);
  if (what === "run") await NodeTimersPromises.setTimeout(Number(rest) * 1000);
  const text = { run: "Finished.", say: rest }[what] ?? "Received.";
  const update = { sessionUpdate: "agent_message_chunk", content: { type: "text", text } };
  send({ method: "session/update", params: { sessionId, update } });
  return { stopReason: "end_turn" };
}

const methods = {
  initialize: () => ({
    protocolVersion: 1,
    agentCapabilities: { loadSession: true },
    agentInfo: { name: "Recorder", version: "1" },
    authMethods: [],
  }),
  "session/new": () => ({ sessionId: NodeCrypto.randomUUID(), models }),
  "session/load": () => ({ models }),
  "session/prompt": answer,
};

NodeReadline.createInterface({ input: process.stdin }).on("line", async (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined || !method) return;
  send({ id, result: (await methods[method]?.(params)) ?? {} });
});
