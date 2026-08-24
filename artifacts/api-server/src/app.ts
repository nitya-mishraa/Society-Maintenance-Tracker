import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import path from "node:path";
import { existsSync } from "node:fs";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();
const frontendDirectory = path.resolve(
  __dirname,
  "..",
  "..",
  "society-maintenance-tracker",
  "dist",
  "public",
);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

app.use("/api", router);

if (existsSync(frontendDirectory)) {
  app.use(express.static(frontendDirectory));

  // Keep API requests above this handler. Any other path belongs to the
  // React app so refreshes and direct links resolve through its router.
  app.get("/{*splat}", (_req, res): void => {
    res.sendFile(path.join(frontendDirectory, "index.html"));
  });
} else {
  logger.warn(
    { frontendDirectory },
    "Frontend build is missing; serving API routes only",
  );
}

export default app;
