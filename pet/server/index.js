"use strict";

const config = require("./config");
const store = require("./store");
const { createServer } = require("./http");

async function waitForMysql() {
  let last = null;
  for (let i = 0; i < 40; i += 1) {
    try {
      await store.applySchema();
      if (await store.ping()) return;
    } catch (error) {
      last = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw last || new Error("MySQL ping failed");
}

async function main() {
  await waitForMysql();
  const server = createServer();
  server.listen(config.port, "127.0.0.1", () => {
    process.stdout.write(`xinxin-pet api http://127.0.0.1:${config.port} mysql=${config.mysql.host}:${config.mysql.port}/${config.mysql.database}\n`);
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
