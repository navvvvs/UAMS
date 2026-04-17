import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import type { Express } from "express";
import { corsAllowlist, env } from "../env";

export function applySecurity(app: Express) {
  app.disable("x-powered-by");

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          "default-src": ["'self'"],
          "script-src": ["'self'"],
          "style-src": ["'self'", "'unsafe-inline'"],
          "img-src": ["'self'", "data:"],
          "connect-src": ["'self'"],
          "frame-ancestors": ["'none'"]
        }
      },
      frameguard: { action: "deny" },
      referrerPolicy: { policy: "no-referrer" }
    })
  );

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (corsAllowlist.includes(origin)) return cb(null, true);
        // Don't throw (which becomes a 500); just omit CORS headers.
        return cb(null, false);
      },
      credentials: true,
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id", "X-CSRF-Token", "x-csrf-token"]
    })
  );

  app.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  // Basic global rate limit to dampen abuse/DDoS in front of upstream WAF/CDN
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 600,
      standardHeaders: true,
      legacyHeaders: false
    })
  );

  // Tighten JSON body size
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });

  app.use((req, res, next) => {
    // enforce a max content-length pre-check where possible
    const cl = req.headers["content-length"];
    if (cl && Number(cl) > env.MAX_JSON_BODY_BYTES && req.is("application/json")) {
      return res.status(413).json({ message: "Payload too large" });
    }
    next();
  });
}

