import type { RequestHandler } from "express";
import { unauthorized, forbidden } from "../errors";
import { verifyAccessToken, type JwtClaims } from "../auth/jwt";

declare global {
  namespace Express {
    interface Request {
      auth?: JwtClaims;
    }
  }
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return next(unauthorized());
  const token = header.slice("Bearer ".length);
  try {
    req.auth = verifyAccessToken(token);
    return next();
  } catch {
    return next(unauthorized());
  }
};

export function requireRole(...roles: JwtClaims["role"][]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) return next(unauthorized());
    if (!roles.includes(req.auth.role)) return next(forbidden());
    next();
  };
}

