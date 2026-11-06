/**
 * PERSIST-USER-ON-SEND-SMOKE-001
 * User bubble must hit disk before compaction / skills / specialty can fail.
 * Packaging must run this case and stop when it fails.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

export const CASE_ID = "PERSIST-USER-ON-SEND-SMOKE-001";

function readFirstExisting(candidates: string[]) {
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error(`Missing source for ${CASE_ID}: ${candidates.join(" | ")}`);
  return readFileSync(found, "utf8");
}

const here = dirname(fileURLToPath(import.meta.url));
const context = readFirstExisting([
  resolve(here, "./model-chat-context-service.ts"),
  resolve(here, "../../../../../../shared/apps/desktop/src/main/model-chat-context-service.ts")
]);
const chat = readFirstExisting([
  resolve(here, "./model-chat-service.ts"),
  resolve(here, "../../../../../../shared/apps/desktop/src/main/model-chat-service.ts")
]);
const failure = readFirstExisting([
  resolve(here, "./model-chat-failure-service.ts"),
  resolve(here, "../../../../../../shared/apps/desktop/src/main/model-chat-failure-service.ts")
]);

test(`${CASE_ID} persists the user turn before compaction callModel`, () => {
  assert.match(context, /async persistIncomingUserTurn\(/);
  assert.match(context, /Disk-first: user turn must survive compaction failure/);
  const prepareBody = context.slice(context.indexOf("async prepare("));
  const earlyPersist = prepareBody.indexOf("persistIncomingUserTurn");
  const compactCall = prepareBody.indexOf("needsCompact");
  assert.ok(earlyPersist >= 0 && compactCall >= 0, "prepare must call early persist and compact");
  assert.ok(earlyPersist < compactCall, "persistIncomingUserTurn must run before needsCompact");
});

test(`${CASE_ID} chat starts disk persist before loadSkills / specialty`, () => {
  assert.match(chat, /persistIncomingUserTurn:/);
  assert.match(chat, /this\.dependencies\.persistIncomingUserTurn\(/);
  const chatBody = chat.slice(chat.indexOf("async chat("));
  const early = chatBody.indexOf("this.dependencies.persistIncomingUserTurn(");
  const skills = chatBody.indexOf("this.dependencies.loadSkills(");
  assert.ok(early >= 0 && skills >= 0);
  assert.ok(early < skills, "chat must persist user before loadSkills");
  assert.match(chat, /userMessage: failureUserMessage\(\)/);
});

test(`${CASE_ID} failure path can restore a missing user bubble`, () => {
  assert.match(failure, /userMessage\?:/);
  assert.match(failure, /Ensure the inbound user bubble survives failure/);
  assert.match(failure, /state\.messages\.push\(\{[\s\S]*role:\s*"user"/);
});
