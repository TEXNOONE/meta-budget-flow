export const DEAL_STAGES = [
  { value: "new", label: "Yangi" },
  { value: "contacted", label: "Aloqada" },
  { value: "proposal", label: "Taklif yuborildi" },
  { value: "negotiation", label: "Muzokarada" },
  { value: "won", label: "Yutildi" },
  { value: "lost", label: "Yo'qotildi" },
] as const;
export type DealStage = (typeof DEAL_STAGES)[number]["value"];
export const stageLabel = (s: string) => DEAL_STAGES.find((x) => x.value === s)?.label ?? s;

export const TASK_PRIORITIES = [
  { value: "low", label: "Past" },
  { value: "medium", label: "O'rta" },
  { value: "high", label: "Yuqori" },
] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number]["value"];
export const priorityLabel = (s: string) => TASK_PRIORITIES.find((x) => x.value === s)?.label ?? s;

export const TASK_STATUSES = [
  { value: "pending", label: "Kutilmoqda" },
  { value: "done", label: "Bajarildi" },
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number]["value"];

type DealLike = { stage: string; value: number | string; lead_id: string | null };

/** Deal pipeline summary. Deal value is potential sale value, not collected payment or profit. */
export function dealStats(deals: DealLike[], leadCount: number) {
  const total = deals.reduce((s, d) => s + Number(d.value || 0), 0);
  const won = deals.filter((d) => d.stage === "won");
  const wonValue = won.reduce((s, d) => s + Number(d.value || 0), 0);
  const open = deals.filter((d) => d.stage !== "won" && d.stage !== "lost").length;
  const wonLeads = new Set(won.map((d) => d.lead_id).filter(Boolean)).size;
  const conversion = leadCount > 0 ? (wonLeads / leadCount) * 100 : 0;
  return { total, wonValue, open, conversion };
}
