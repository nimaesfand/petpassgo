// Runs once when the server starts, before any request.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { isPreview, refuseWrongEnv } = await import("./lib/envGuard.mjs");
  refuseWrongEnv();
  if (isPreview()) (await import("./lib/outboundDoor.js")).installDoor();
}
