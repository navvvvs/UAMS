import type { ErrorRequestHandler } from "express";
import { HttpError } from "../errors";
import { logger } from "../logger";

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  const requestId = res.getHeader("x-request-id");
  const rid = typeof requestId === "string" ? requestId : undefined;

  // Handle invalid JSON bodies from express.json/body-parser
  // (otherwise they look like "internal server error" to the client).
  const anyErr = err as any;
  if (
    anyErr &&
    (anyErr.type === "entity.parse.failed" ||
      (anyErr instanceof SyntaxError && (anyErr.status === 400 || anyErr.statusCode === 400)))
  ) {
    return res.status(400).json({ message: "Invalid JSON body", requestId: rid });
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message, requestId: rid });
  }

  // Log detailed error server-side only.
  logger.error({ err, requestId: rid }, "unhandled_error");
  return res.status(500).json({ message: "Internal server error", requestId: rid });
};

