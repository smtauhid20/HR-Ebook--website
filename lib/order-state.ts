// Order status state machine (mirrors the DB functions). Pure => unit-tested.
export type OrderStatus = "pending" | "processing" | "paid" | "completed" | "rejected" | "refunded";

const ALLOWED: Record<OrderStatus, OrderStatus[]> = {
  pending: ["processing", "paid", "rejected"],
  processing: ["paid", "rejected"],
  paid: ["completed", "refunded"],
  completed: ["refunded"],
  rejected: [],
  refunded: [],
};

export const canTransition = (from: OrderStatus, to: OrderStatus) => ALLOWED[from].includes(to);

export const STATUS_BN: Record<OrderStatus, string> = {
  pending: "যাচাই বাকি",
  processing: "প্রক্রিয়াধীন",
  paid: "পেমেন্ট নিশ্চিত",
  completed: "সম্পন্ন (ইবুক পাঠানো হয়েছে)",
  rejected: "বাতিল",
  refunded: "রিফান্ড",
};
