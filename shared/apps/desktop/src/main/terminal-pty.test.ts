import assert from "node:assert/strict";
import test from "node:test";
import { decodeTerminalChunk } from "./terminal-pty.ts";

test("decodes terminal chunks as UTF-8 including Chinese paths", () => {
  assert.equal(decodeTerminalChunk("财务系统"), "财务系统");
  assert.equal(decodeTerminalChunk(Buffer.from("PS C:\\workspace\\财务系统>", "utf8")), "PS C:\\workspace\\财务系统>");
});
