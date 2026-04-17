import multer from "multer";
import { env } from "./env";

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_BYTES }
});

