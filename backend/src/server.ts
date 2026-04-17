import { createServer } from "node:http";
import { Server } from "socket.io";
import { makeApp } from "./app";
import { env, corsAllowlist } from "./env";
import { registerSocketHandlers } from "./sockets";
import { logger } from "./logger";

const app = makeApp();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: corsAllowlist,
    credentials: true
  }
});

app.locals.io = io;
registerSocketHandlers(io);

httpServer.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, "backend_listening");
});

