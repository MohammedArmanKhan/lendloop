import type { Category, Condition, LoanStatus } from "../../convex/validators";

// Typed as records so that adding a value to the schema fails the typecheck
// until it has a label here.
export const categoryLabels: Record<Category, string> = {
  power_tools: "Power tools",
  hand_tools: "Hand tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  cleaning: "Cleaning",
  other: "Other",
};

export const conditionLabels: Record<Condition, string> = {
  new: "New",
  good: "Good",
  fair: "Fair",
  worn: "Worn",
};

export const statusLabels: Record<LoanStatus, string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  declined: "Declined",
  returned: "Returned",
};
