"use strict";

const { createServer } = require("./http");
const db = require("../server/db");

const port = Number(process.env.PET_CLOUD_PORT) || 3790;

async function main() {
  await db.applySchema();
  const server = createServer({
    authOrigin: process.env.AUTH_ORIGIN || process.env.PET_AUTH_ORIGIN || ""
  });
  server.listen(port, "127.0.0.1", () => {
    process.stdout.write(`pet-cloud http://127.0.0.1:${port}\n`);
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
