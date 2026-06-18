import { Router, Request, Response } from "express";
import { ZodError } from "zod";

import { db } from "../db/client";
import { orders } from "../db/schema";
import { ensureRedisConnection, redisClient } from "../redis";
import { idempotencyHeaderSchema, orderPayloadSchema } from "../validation/order";

const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60;
const RATE_LIMIT_WINDOW_SECONDS = 60;
const RATE_LIMIT_MAX_REQUESTS = 10;

const router = Router();

router.post("/order", async (req: Request, res: Response) => {
  try {
    const headerResult = idempotencyHeaderSchema.parse({
      idempotencyKey: req.header("Idempotency-Key"),
    });

    const payload = orderPayloadSchema.parse(req.body);

    await ensureRedisConnection();

    const rateLimitKey = `rate:${req.ip ?? "unknown"}`;
    const reqCount = await redisClient.incr(rateLimitKey);
    if (reqCount === 1) {
      await redisClient.expire(rateLimitKey, RATE_LIMIT_WINDOW_SECONDS);
    }

    if (reqCount > RATE_LIMIT_MAX_REQUESTS) {
      req.log.warn({ ip: req.ip }, "Rate limit exceeded");
      return res.status(429).json({
        message: "Too many requests",
      });
    }

    const idempotencyStorageKey = `idem:${headerResult.idempotencyKey}`;
    const idempotencyLocked = await redisClient.set(idempotencyStorageKey, "processing", {
      EX: IDEMPOTENCY_TTL_SECONDS,
      NX: true,
    });

    if (!idempotencyLocked) {
      req.log.info({ idempotencyKey: headerResult.idempotencyKey }, "Duplicate request skipped");
      return res.status(200).json({
        message: "Order already processed",
      });
    }

    try {
      await db.insert(orders).values({
        idempotencyKey: headerResult.idempotencyKey,
        email: payload.customer_email,
        amount: payload.total_amount,
      });
    } catch (dbError) {
      await redisClient.del(idempotencyStorageKey);
      throw dbError;
    }

    await redisClient.set(idempotencyStorageKey, payload.order_id, {
      EX: IDEMPOTENCY_TTL_SECONDS,
      XX: true,
    });

    return res.status(201).json({
      message: "Order processed successfully",
      order_id: payload.order_id,
    });
  } catch (error) {
    if (error instanceof ZodError) {
      req.log.warn({ issues: error.issues }, "Validation failed");
      return res.status(400).json({
        message: "Invalid request",
        errors: error.issues,
      });
    }

    req.log.error({ error }, "Order webhook failed");
    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

export default router;


router.get("/orders", async (_req, res) => {
    try {
      const allOrders = await db.select().from(orders);
  
      return res.status(200).json(allOrders);
    } catch (error) {
      return res.status(500).json({
        message: "Failed to fetch orders",
      });
    }
  });


  import { eq } from "drizzle-orm";

router.put("/order/:id", async (req, res) => {
  try {
    const { customer_email, total_amount } = req.body;

    await db
      .update(orders)
      .set({
        email: customer_email,
        amount: total_amount,
      })
      .where(eq(orders.id, req.params.id));

    return res.status(200).json({
      message: "Order updated",
    });
  } catch (error) {
    console.error("UPDATE ERROR:", error);
  
    return res.status(500).json({
      message: "Failed to update order",
    });
  }
});


router.delete("/order/:id", async (req, res) => {
    try {
      await db
        .delete(orders)
        .where(eq(orders.id, req.params.id));
  
      return res.status(200).json({
        message: "Order deleted",
      });
    } catch (error) {
      return res.status(500).json({
        message: "Failed to delete order",
      });
    }
  });


  import { eq } from "drizzle-orm";

router.get("/order/:id", async (req, res) => {
  try {
    const result = await db
      .select()
      .from(orders)
      .where(eq(orders.id, req.params.id));

    return res.status(200).json(result);
  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch order",
    });
  }
});