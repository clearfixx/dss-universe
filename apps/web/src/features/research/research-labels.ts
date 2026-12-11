const REVIEW_LABELS: Record<string, string> = {
  SUBMITTED: "Надіслано на перевірку",
  CHANGES_REQUESTED: "Потрібні зміни",
  REJECTED: "Відхилено",
  PUBLISHED: "Опубліковано",
  SUPERSEDED: "Замінено новою ревізією",
  WITHDRAWN: "Відкликано",
  IN_REVIEW: "На перевірці",
  ROLLED_BACK: "Відкочено",
  RESTORED: "Відновлено",
};

export function researchReviewLabel(value: string | null | undefined): string {
  return value ? (REVIEW_LABELS[value] ?? "Інший стан") : "Стан невідомий";
}
