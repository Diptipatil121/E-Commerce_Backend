import { z } from "zod";

export const idempotencyHeaderSchema = z.object({
  idempotencyKey: z.string().trim().min(1, "Idempotency-Key header is required"),
});

export const orderPayloadSchema = z
  .object({
    order_id: z.string().trim().min(1, "order_id is required"),
    customer_email: z.email("customer_email must be a valid email"),
    total_amount: z
      .number()
      .int("total_amount must be an integer in paise/cents")
      .nonnegative("total_amount must be non-negative"),
  })
  .strict();

export type OrderPayload = z.infer<typeof orderPayloadSchema>;
