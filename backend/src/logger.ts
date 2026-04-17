import pino from "pino";
import pinoHttp from "pino-http";
import { randomUUID } from "node:crypto";

export const logger = pino({
  level: process.env.NODE_ENV === "production" ? "info" : "debug",
  redact: {
    paths: ["req.headers.authorization", "req.headers.cookie", "req.body.password", "req.body.refreshToken"],
    remove: true
  }
});

export const httpLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const existing = req.headers["x-request-id"];
    const id = typeof existing === "string" && existing ? existing : randomUUID();
    res.setHeader("x-request-id", id);
    return id;
  },
  customSuccessMessage: () => "request completed",
  customErrorMessage: () => "request errored"
});

