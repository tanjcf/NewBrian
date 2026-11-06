/** Stream events must not fail the turn when the renderer window is already gone. */
export function sendWhileRendererAlive(
  sender: { send: (channel: string, payload: unknown) => void; isDestroyed?: () => boolean },
  channel: string,
  payload: unknown
) {
  try {
    if (sender.isDestroyed?.()) return;
    sender.send(channel, payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/has been destroyed/i.test(message)) return;
    throw error;
  }
}
