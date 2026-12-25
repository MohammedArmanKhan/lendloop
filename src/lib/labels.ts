import type {
  AutomationKind,
  Category,
  Condition,
  DeliveryStatus,
  LoanStatus,
} from "../../convex/validators";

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

const automationLabels: Record<AutomationKind, string> = {
  request_created: "Request notification",
  request_status_changed: "Status notification",
  overdue_reminder: "Reminder",
};

const deliveryLabels: Record<DeliveryStatus, string> = {
  pending: "being sent",
  sent: "sent",
  failed: "failed",
};

/** For example "Reminder sent 2 days ago". */
export function activityText(
  event: { kind: AutomationKind; status: DeliveryStatus; at: number },
  now: number,
): string {
  const text = `${automationLabels[event.kind]} ${deliveryLabels[event.status]}`;
  const minutes = Math.round((event.at - now) / 60_000);
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (minutes > -1) return `${text} just now`;
  if (minutes > -60) return `${text} ${format.format(minutes, "minute")}`;
  const hours = Math.round(minutes / 60);
  if (hours > -24) return `${text} ${format.format(hours, "hour")}`;
  return `${text} ${format.format(Math.round(hours / 24), "day")}`;
}
