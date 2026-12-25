import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  automationKind,
  category,
  condition,
  deliveryStatus,
  loanStatus,
  role,
} from "./validators";

export default defineSchema({
  users: defineTable({
    // Clerk identity, taken from the verified JWT and never from client arguments.
    tokenIdentifier: v.string(),
    name: v.string(),
    // Only used to address notifications. Never returned to other users.
    email: v.optional(v.string()),
    role,
    isTrustedLender: v.boolean(),
  }).index("by_token", ["tokenIdentifier"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
    // Soft delete, so that loan history keeps a valid reference.
    isRemoved: v.boolean(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_removed_and_category", ["isRemoved", "category"]),

  // A borrow request and the resulting loan are one record moving through statuses.
  loans: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    // Copied from the tool (ownership never changes) to index incoming requests.
    ownerId: v.id("users"),
    // Calendar days as "YYYY-MM-DD", both inclusive. They sort as strings.
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatus,
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
  })
    .index("by_borrower", ["borrowerId"])
    .index("by_owner", ["ownerId"])
    .index("by_tool_and_status", ["toolId", "status"])
    .index("by_status_and_end_date", ["status", "endDate"]),

  // One row per notification or reminder. Convex has no unique constraint, so
  // writers must look up idempotencyKey and insert in the same mutation.
  automationEvents: defineTable({
    idempotencyKey: v.string(),
    loanId: v.id("loans"),
    recipientId: v.id("users"),
    kind: automationKind,
    status: deliveryStatus,
    attempts: v.number(),
    lastError: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_idempotency_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),
});
