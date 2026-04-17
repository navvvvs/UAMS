import express from "express";
import cookieParser from "cookie-parser";
import { httpLogger } from "./logger";
import { applySecurity } from "./middleware/security";
import { errorHandler } from "./middleware/errorHandler";
import { env } from "./env";
import { upload } from "./upload";
import { authRouter } from "./routes/auth";
import { teacherRouter } from "./routes/teacher";
import { studentRouter } from "./routes/student";
import { adminRouter } from "./routes/admin";

export function makeApp() {
  const app = express();
  applySecurity(app);
  app.use(httpLogger);
  app.use(cookieParser());
  app.use(express.json({ limit: env.MAX_JSON_BODY_BYTES }));

  app.get("/healthz", (_req, res) => res.json({ ok: true }));

  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/teacher", teacherRouter);
  app.use("/api/v1/student", studentRouter);
  app.use("/api/v1/admin", adminRouter);

  app.use(errorHandler);
  return app;
}

