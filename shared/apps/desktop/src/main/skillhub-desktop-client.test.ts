import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { deflateRawSync } from "node:zlib";
import {
  extractZipToDir,
  SkillHubDesktopClient,
  skillHubSceneCategory
} from "./skillhub-desktop-client.ts";

function zipStore(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const chunks: Buffer[] = [];
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const compressed = deflateRawSync(entry.data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0, 6);
    header.writeUInt16LE(8, 8);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(entry.data.length, 22);
    header.writeUInt16LE(name.length, 26);
    header.writeUInt16LE(0, 28);
    chunks.push(header, name, compressed);
  }
  chunks.push(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  return Buffer.concat(chunks);
}

test("maps SkillHub scenes onto expert categories", () => {
  assert.equal(skillHubSceneCategory("content"), "06-ContentCreative");
  assert.equal(skillHubSceneCategory("engineering"), "02-Engineering");
  assert.equal(skillHubSceneCategory("ui"), "13-UIDesign");
  assert.equal(skillHubSceneCategory("slides"), "19-Slides");
  assert.equal(skillHubSceneCategory("landing"), "26-Landing");
  assert.equal(skillHubSceneCategory("ai"), "33-AiStyle");
});

test("extracts a deflated zip into the destination", async () => {
  const dir = await mkdtemp(join(tmpdir(), "skillhub-zip-"));
  try {
    const zip = zipStore([{ name: "SKILL.md", data: Buffer.from("# demo\n", "utf8") }]);
    const files = await extractZipToDir(zip, dir);
    assert.deepEqual(files, ["SKILL.md"]);
    assert.equal(await readFile(join(dir, "SKILL.md"), "utf8"), "# demo\n");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("search and install call SkillHub desktop APIs with the bearer", async () => {
  const dir = await mkdtemp(join(tmpdir(), "skillhub-dl-"));
  const calls: string[] = [];
  try {
    const zip = zipStore([{ name: "SKILL.md", data: Buffer.from("# pack\n", "utf8") }]);
    const client = new SkillHubDesktopClient({
      readOrigin: async () => "https://skillhub.example.test",
      readAccessToken: async () => "desktop-token",
      fetchImpl: (async (url, init) => {
        calls.push(`${init?.method || "GET"} ${String(url)}`);
        if (String(url).includes("/api/desktop/catalog")) {
          return new Response(JSON.stringify({
            code: 0,
            data: [{ slug: "garden-demo", displayName: "演示", expertName: "演示专家", expertDuty: "讲清结构", pluginName: "演示插件", tools: ["读取大纲"], scene: "content", version: "1.0.0", kind: "skill", summary: "s", ownerHandle: "秘密花园", score: 10 }]
          }), { status: 200 });
        }
        if (String(url).includes("/install")) {
          return new Response(JSON.stringify({
            code: 0,
            data: { ok: true, slug: "garden-demo", ownerHandle: "秘密花园", installKind: "archive", archive: { version: "1.0.0", downloadUrl: "https://skillhub.example.test/api/desktop/skills/garden-demo/archive" } }
          }), { status: 200 });
        }
        return new Response(zip, { status: 200, headers: { "Content-Type": "application/zip" } });
      }) as typeof fetch
    });
    const hits = await client.search({ kind: "skill" });
    assert.equal(hits[0]?.slug, "garden-demo");
    const installed = await client.installAndDownload({ slug: "garden-demo", destDir: dir });
    assert.equal(installed.resolution.ok, true);
    assert.deepEqual(installed.files, ["SKILL.md"]);
    assert.ok(calls[0]?.includes("/api/desktop/catalog"));
    assert.ok(calls[1]?.includes("/install"));
    assert.ok(calls[2]?.includes("/archive"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
