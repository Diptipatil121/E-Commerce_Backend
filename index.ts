import { env } from "./config";
import { app } from "./server";
import { ensureRedisConnection } from "./redis";

async function start() {
  await ensureRedisConnection();

  app.listen(env.PORT, () => {
    console.log(
      `Order webhook server listening on port ${env.PORT}`,
    );
  });
}

start().catch((error) => {
  console.error("Startup failed", error);
  process.exit(1);
});