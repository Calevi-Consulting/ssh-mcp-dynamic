import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, ChildProcessWithoutNullStreams } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as readline from "readline";

// Runs the compiled server as MCP clients do: a child process speaking
// newline-delimited JSON-RPC over stdio. Covers the wiring in src/index.ts
// (SDK transport and handler registration) that the other tests bypass.

const SERVER = path.join(__dirname, "..", "src", "index.js");

interface RpcResponse {
  jsonrpc: string;
  id: number;
  result?: any;
  error?: { code: number; message: string };
}

let child: ChildProcessWithoutNullStreams;
let tmp: string;
let stderr = "";
let nextId = 1;
const pending = new Map<number, (response: RpcResponse) => void>();

function send(message: object): void {
  child.stdin.write(`${JSON.stringify(message)}\n`);
}

function request(method: string, params: object = {}): Promise<RpcResponse> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`No response to ${method} within 10s; stderr: ${stderr}`));
    }, 10000);
    pending.set(id, (response) => {
      clearTimeout(timer);
      resolve(response);
    });
    send({ jsonrpc: "2.0", id, method, params });
  });
}

let initialized: RpcResponse;

before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ssh-mcp-stdio-"));
  child = spawn(process.execPath, [SERVER], {
    env: {
      PATH: process.env.PATH,
      HOME: tmp,
      SSH_MCP_ALLOWED_HOSTS: "10.0.0.*",
      SSH_MCP_KNOWN_HOSTS: path.join(tmp, "known_hosts"),
    },
  });
  child.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  readline.createInterface({ input: child.stdout }).on("line", (line) => {
    const message = JSON.parse(line) as RpcResponse;
    pending.get(message.id)?.(message);
    pending.delete(message.id);
  });

  initialized = await request("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "stdio-test", version: "0" },
  });
  send({ jsonrpc: "2.0", method: "notifications/initialized" });
});

after(() => {
  child.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("stdio: initialize reports the server name and the tools capability", () => {
  assert.equal(initialized.error, undefined);
  assert.equal(initialized.result.serverInfo.name, "ssh-mcp-dynamic");
  assert.deepEqual(initialized.result.capabilities, { tools: {} });
  assert.match(stderr, /host key checking: strict/);
});

test("stdio: tools/list returns ssh_exec and ssh_sudo_exec", async () => {
  const response = await request("tools/list");
  assert.equal(response.error, undefined);
  const names = response.result.tools.map((tool: { name: string }) => tool.name);
  assert.deepEqual(names.sort(), ["ssh_exec", "ssh_sudo_exec"]);
});

test("stdio: tools/call to a host outside the allowlist returns an isError result", async () => {
  const response = await request("tools/call", {
    name: "ssh_exec",
    arguments: { host: "outside.example", key: "unused", command: "id" },
  });
  assert.equal(response.error, undefined);
  assert.equal(response.result.isError, true);
  assert.match(response.result.content[0].text, /not in SSH_MCP_ALLOWED_HOSTS/);
});

test("stdio: tools/call without a command is a JSON-RPC error", async () => {
  const response = await request("tools/call", {
    name: "ssh_exec",
    arguments: { host: "10.0.0.5" },
  });
  assert.equal(response.result, undefined);
  assert.equal(response.error?.code, -32603);
  assert.match(response.error?.message ?? "", /Parameter 'command' is required/);
});
