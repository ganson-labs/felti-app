/**
 * A free agent for the trials. It speaks ACP, keeps what it was told in a file, and answers
 * `do: run <seconds>` after that long and `do: say <text>` with the text. `do: browse <address>`
 * opens the page in the agent's own browser and leaves what came of it in a file too. Beside that file it keeps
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

/** Where each session finds the tools Felti gives its agents. */
const tools = new Map();
/** Calls one of them, as any agent does. Answers with its words, or with its refusal. */
async function call(sessionId, name, args) {
  // It starts a program between the agent and its tools, and that program is told where they are.
  const { env } = tools.get(sessionId).find((server) => server.name === "t3-code");
  const told = Object.fromEntries(env.map((entry) => [entry.name, entry.value]));
  const sent = {
    authorization: told.T3_ACP_MCP_AUTHORIZATION,
    accept: "application/json, text/event-stream",
    "content-type": "application/json",
  };
  const post = async (id, method, params) => {
    const response = await fetch(told.T3_ACP_MCP_ENDPOINT, {
      method: "POST",
      headers: sent,
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    });
    const session = response.headers.get("mcp-session-id");
    if (session) sent["mcp-session-id"] = session;
    // A long answer comes with news of its progress before it.
    const frames = (await response.text()).split("\n").map((row) => row.replace(/^data:/, ""));
    return frames
      .filter((row) => row.trim().startsWith("{"))
      .map((row) => JSON.parse(row))
      .find((frame) => frame.id === id);
  };
  const clientInfo = { name: "Recorder", version: "1" };
  await post(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo });
  await post(undefined, "notifications/initialized");
  const { result, error } = await post(2, "tools/call", { name, arguments: args });
  const words = result?.content?.map((item) => item.text ?? "").join("\n");
  return {
    refused: Boolean(error ?? result.isError),
    words: error?.message ?? words,
    page: result?.structuredContent,
  };
}
async function browse(sessionId, url) {
  const look = async () => {
    const opened = await call(sessionId, "preview_open", { url });
    return opened.refused
      ? opened
      : call(sessionId, "preview_snapshot", { save: true, includeImage: true });
  };
  const seen = await look().catch((error) => ({ refused: true, words: String(error.stack) }));
  await NodeFSP.appendFile(process.argv[2] + ".browsed", JSON.stringify(seen) + "\n");
}

async function answer({ sessionId, prompt }) {
  const told = prompt.map((block) => block.text ?? "").join("\n");
  await NodeFSP.appendFile(process.argv[2], told + "\n");
  const [, what, rest] = [...told.matchAll(/^do: (run|say|browse) (.+)$/gm)].at(-1) ?? [];
  await NodeFSP.appendFile(process.argv[2] + ".sessions", `${sessionId} ${rest}\n`);
  if (what === "run") await NodeTimersPromises.setTimeout(Number(rest) * 1000);
  if (what === "browse") await browse(sessionId, rest);
  const text = { run: "Finished.", say: rest, browse: "Looked." }[what] ?? "Received.";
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
  "session/new": ({ mcpServers }) => {
    const sessionId = NodeCrypto.randomUUID();
    tools.set(sessionId, mcpServers);
    return { sessionId, models };
  },
  "session/load": ({ sessionId, mcpServers }) => {
    tools.set(sessionId, mcpServers);
    return { models };
  },
  "session/prompt": answer,
};

NodeReadline.createInterface({ input: process.stdin }).on("line", async (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined || !method) return;
  send({ id, result: (await methods[method]?.(params)) ?? {} });
});
