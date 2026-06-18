import express, { Request, Response } from "express";
import pino from "pino";
import pinoHttp from "pino-http";

import orderRoutes from "./routes/order.routes";

const logger = pino({
  level: process.env.NODE_ENV === "production" ? "info" : "debug",
});

export const app = express();

app.use(express.json({ limit: "100kb" }));

app.use(
  pinoHttp({
    logger,
    serializers: {
      req: (req) => {
        const safeBody =
          req.body && typeof req.body === "object"
            ? {
                order_id:
                  "order_id" in req.body && typeof req.body.order_id === "string"
                    ? req.body.order_id
                    : undefined,
                total_amount:
                  "total_amount" in req.body && typeof req.body.total_amount === "number"
                    ? req.body.total_amount
                    : undefined,
              }
            : undefined;

        return {
          method: req.method,
          url: req.url,
          idempotencyKeyPresent: Boolean(req.headers["idempotency-key"]),
          body: safeBody,
        };
      },
    },
  }),
);

app.use("/api/webhook", orderRoutes);

app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({ status: "ok" });
});
