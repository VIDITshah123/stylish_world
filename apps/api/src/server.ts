import { buildApp } from "./app.js";
import { seedDatabase } from "./db/seed/seed-data.js";
import { startBackgroundScheduler } from "./jobs/scheduler.js";

async function main() {
  const app = await buildApp();

  if (app.ctx.env.NODE_ENV !== "production") {
    await seedDatabase(app.ctx.sqlite, {
      ownerEmail: app.ctx.env.OWNER_EMAIL,
      storeStateCode: app.ctx.env.STORE_STATE_CODE,
    });
  }

  const stopJobs = startBackgroundScheduler({
    sqlite: app.ctx.sqlite,
    env: app.ctx.env,
    logger: app.ctx.logger,
    mailer: app.ctx.mailer,
    paymentProvider: app.ctx.paymentProvider,
  });

  const shutdown = async (signal: string) => {
    app.ctx.logger.info({ signal }, "Shutting down API cleanly");
    stopJobs();
    await app.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ port: app.ctx.env.API_PORT, host: "0.0.0.0" });
  app.ctx.logger.info(
    { port: app.ctx.env.API_PORT },
    "Stylish World API listening",
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
