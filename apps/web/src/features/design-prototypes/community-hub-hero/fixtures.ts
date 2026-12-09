/** Demonstration data only: invented people and topics, no real personal data, nothing is fetched or saved. */
import type { PresenceKind } from "./presence-model";

export type HubRole = "admin" | "member" | "guest";
export type HubViewer = Readonly<{ name: string; initials: string; role: HubRole }>;

export type HubScenario = Readonly<{
  viewer: HubViewer;
  announcement: boolean;
  /** All queues zero: allowed and must look calm, not broken. */
  moderationEmpty: boolean;
  longContent: boolean;
  presence: PresenceKind;
  birthdays: boolean;
}>;

const admin: HubViewer = { name: "DSS Admin", initials: "DA", role: "admin" };
const member: HubViewer = { name: "Олена", initials: "О", role: "member" };
const guest: HubViewer = { name: "Гість", initials: "Г", role: "guest" };
const longName: HubViewer = { name: "Олександра-Марія Коваленко", initials: "ОК", role: "admin" };

const base: HubScenario = { viewer: admin, announcement: true, moderationEmpty: false, longContent: false, presence: "default", birthdays: true };

export function getScenario(id: string): HubScenario {
  switch (id) {
    case "member": return { ...base, viewer: member };
    case "guest": return { ...base, viewer: guest };
    case "no-announcement": return { ...base, announcement: false };
    case "empty-queue": return { ...base, moderationEmpty: true };
    case "long-content": return { ...base, viewer: longName, longContent: true };
    case "online-empty": return { ...base, presence: "empty" };
    case "members-only": return { ...base, presence: "members-only" };
    case "guests-only": return { ...base, presence: "guests-only" };
    case "no-birthdays": return { ...base, birthdays: false };
    default: return base;
  }
}

export function greetingFor(viewer: HubViewer): string {
  if (viewer.role === "guest") return "Вітаємо у спільноті!";
  return `Вітаємо, ${viewer.name}!`;
}

export const heroStats = [
  { id: "members", label: "Учасники", value: "2 748" },
  { id: "topics", label: "Теми", value: "5 412" },
  { id: "posts", label: "Дописи", value: "48 126" },
  { id: "sections", label: "Розділи", value: "18" },
] as const;

export type HubCategory = Readonly<{ id: string; name: string; icon: "code" | "layers" | "users" | "cap"; description: string; subcategories: string; topics: string; replies: string; last: string }>;

export const categories: readonly HubCategory[] = [
  { id: "dev", name: "Розробка", icon: "code", description: "Обговорення технологій, архітектури та найкращих практик.", subcategories: "Next.js · React · Backend", topics: "1 248", replies: "12 840", last: "Олена · 14:20" },
  { id: "product", name: "Продукт", icon: "layers", description: "Розвиток продуктів, ідеї та зворотний зв'язок.", subcategories: "Ідеї · Архітектура", topics: "842", replies: "8 420", last: "Ігор · 11:47" },
  { id: "community", name: "Спільнота", icon: "users", description: "Знайомство, обговорення та життя спільноти.", subcategories: "Загальне · Події", topics: "416", replies: "4 210", last: "Марта · вчора" },
  { id: "learning", name: "Навчання", icon: "cap", description: "Гайди, корисні матеріали та обмін знаннями.", subcategories: "Гайди · Кар'єра", topics: "1 106", replies: "9 830", last: "Андрій · вчора" },
];

export type ActivityKind = "topic" | "reply";
export type ActivityItem = Readonly<{ id: string; title: string; author: string; when: string; replies: number; kind: ActivityKind }>;

export const activityItems: readonly ActivityItem[] = [
  { id: "a1", title: "Тестуємо новий функціонал", author: "DSS Admin", when: "5 год тому", replies: 12, kind: "topic" },
  { id: "a2", title: "Оптимізація білда Next.js 16", author: "Олена Коваль", when: "сьогодні, 14:20", replies: 24, kind: "reply" },
  { id: "a3", title: "Вітання новоприбулим", author: "DSS Admin", when: "6 год тому", replies: 8, kind: "topic" },
  { id: "a4", title: "Кешування в NestJS: практичні стратегії", author: "Ігор Шевчук", when: "сьогодні, 11:47", replies: 16, kind: "reply" },
  { id: "a5", title: "Обговорення Next.js 16", author: "Марта Бойко", when: "вчора", replies: 24, kind: "topic" },
];

export const longActivity: ActivityItem = {
  id: "a-long",
  title: "Дуже довга назва обговорення про архітектуру та масштабування великих програмних систем у сучасному середовищі",
  author: "Олександра-Марія Коваленко",
  when: "щойно",
  replies: 1284503,
  kind: "topic",
};

export const trendingItems: readonly ActivityItem[] = [activityItems[1]!, activityItems[3]!];
export const helpItems: readonly ActivityItem[] = [{ id: "h1", title: "Питання щодо Prisma 7", author: "Максим", when: "2 год тому", replies: 0, kind: "topic" }];
export const pinnedItems: readonly ActivityItem[] = [
  { id: "n1", title: "Правила спільноти", author: "DSS Team", when: "Закріплено", replies: 12, kind: "topic" },
  { id: "n2", title: "Знайомство з Community Hub", author: "DSS Team", when: "Закріплено", replies: 8, kind: "topic" },
];
export const subscriptionItems: readonly ActivityItem[] = [activityItems[1]!, activityItems[4]!];

export const ranking = [
  { name: "Олена Коваль", score: 482 },
  { name: "Ігор Шевчук", score: 365 },
  { name: "Марта Бойко", score: 294 },
] as const;

export const queueLabels = ["Скарги", "Премодерація", "Апеляції", "Автоприховані"] as const;
export const queueCounts = [2, 1, 1, 0] as const;

export const community = {
  record: { value: "1 842", date: "7 грудня 2026" },
  newcomer: "Daniel Frost",
  birthdays: { names: "Marina K. та ще 2" },
};

export const announcement = {
  title: "Оголошення спільноти",
  text: "Запускаємо серію технічних стрімів DSS Universe — перша зустріч уже цього тижня!",
  details: "Демонстраційне оголошення. Розклад і посилання на трансляції з'являться в окремому матеріалі.",
};
