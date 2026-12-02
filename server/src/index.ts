import { env } from "./config/env.js";
import { connectDatabase } from "./config/db.js";
import { ensureDefaultSeed } from "./jobs/seed.js";
import { createApp } from "./app.js";

async function bootstrap() {
  await connectDatabase();
  await ensureDefaultSeed();

  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`[Server] Sehat Stock Express API running at http://localhost:${env.PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error("[Server] Fatal startup error:", err);
  process.exit(1);
});
