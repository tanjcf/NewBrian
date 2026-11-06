process.env.NEWBRAIN_E2E_FORCE_FRESH = "0";
process.env.NEWBRAIN_E2E_REMOTE_DEBUG_PORT ||= "9462";
const { createSceneTestCdpClient } = await import("./scene-test-cdp-client.mjs");
const client = await createSceneTestCdpClient(Number(process.env.NEWBRAIN_E2E_REMOTE_DEBUG_PORT));
try {
  const info = await client.evaluate(`(() => {
    const trigger = document.querySelector(".brain-workspace-trigger, .brain-workspace-switcher");
    const btn = document.querySelector(".brain-workspace-trigger");
    const r = btn?.getBoundingClientRect();
    return {
      trigger: trigger ? { tag: trigger.tagName, className: trigger.className, text: trigger.innerText?.slice(0, 80), rect: r && { x: r.x, y: r.y, w: r.width, h: r.height } } : null,
      button: btn ? { x: r.x, y: r.y, w: r.width, h: r.height, visible: r.width > 0 && r.height > 0 } : null,
      switcherHtml: document.querySelector(".brain-workspace-switcher")?.outerHTML?.slice(0, 500) || null,
      menu: Boolean(document.querySelector(".brain-workspace-menu"))
    };
  })()`);
  console.log(JSON.stringify(info, null, 2));
} finally {
  client.socket.close();
}
