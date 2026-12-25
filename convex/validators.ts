import { v, type Infer } from "convex/values";

export const role = v.union(v.literal("user"), v.literal("admin"));

export const category = v.union(
  v.literal("power_tools"),
  v.literal("hand_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("cleaning"),
  v.literal("other"),
);

export const condition = v.union(
  v.literal("new"),
  v.literal("good"),
  v.literal("fair"),
  v.literal("worn"),
);

// "Overdue" is not stored: it is an approved loan whose endDate has passed.
export const loanStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
);

export const automationKind = v.union(
  v.literal("request_created"),
  v.literal("request_status_changed"),
  v.literal("overdue_reminder"),
);

export const deliveryStatus = v.union(
  v.literal("pending"),
  v.literal("sent"),
  v.literal("failed"),
);

export type Role = Infer<typeof role>;
export type Category = Infer<typeof category>;
export type Condition = Infer<typeof condition>;
export type LoanStatus = Infer<typeof loanStatus>;
export type AutomationKind = Infer<typeof automationKind>;
export type DeliveryStatus = Infer<typeof deliveryStatus>;
