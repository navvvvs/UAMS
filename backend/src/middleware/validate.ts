import type { RequestHandler } from "express";
import { z, type ZodTypeAny } from "zod";
import { badRequest } from "../errors";

export function validate(opts: {
  body?: ZodTypeAny;
  params?: ZodTypeAny;
  query?: ZodTypeAny;
}): RequestHandler {
  return (req, _res, next) => {
    try {
      if (opts.body) req.body = opts.body.parse(req.body);
      if (opts.params) req.params = opts.params.parse(req.params);
      if (opts.query) req.query = opts.query.parse(req.query);
      next();
    } catch (e: any) {
      const msg = e instanceof z.ZodError ? e.issues.map((i) => i.message).join("; ") : "Validation failed";
      next(badRequest(msg));
    }
  };
}

