/** Demonstration data only: invented people and topics, no real personal data, nothing is fetched or saved. */
import type { AvatarGroupMember } from "@/components/ui/avatar-group";

export type HubViewer = Readonly<{ name: string; role: string }>;
export type HubAnnouncement = Readonly<{ id: string; tone: "info" | "warning"; label: string; title: string; text: string; actionLabel?: string }>;
export type HubCategory = Readonly<{ id: string; name: string; description: string; topics: number }>;
export type HubDiscussion = Readonly<{ id: string; title: string; category: string; author: string; replies: number; when: string }>;

export type HubScenario = Readonly<{
  viewer: HubViewer | null;
  announcement: HubAnnouncement | null;
  categories: readonly HubCategory[];
  discussions: readonly HubDiscussion[];
}>;

export const onlineMembers: readonly AvatarGroupMember[] = [
  { id: "m1", name: "Олена Коваль" },
  { id: "m2", name: "Ігор Шевчук" },
  { id: "m3", name: "Марта Бойко" },
  { id: "m4", name: "Андрій Мельник" },
  { id: "m5", name: "Софія Гнатюк" },
];

export const communityStats = [
  { label: "Учасників", value: "12,4 тис." },
  { label: "Тем", value: "18,9 тис." },
  { label: "Онлайн", value: "1,2 тис." },
] as const;

const categories: readonly HubCategory[] = [
  { id: "dev", name: "Розробка та технології", description: "Мови, фреймворки, інструменти та практики щоденної роботи.", topics: 2840 },
  { id: "arch", name: "Архітектура", description: "Патерни, дизайн систем і масштабування.", topics: 384 },
  { id: "career", name: "Кар'єра та навчання", description: "Резюме, співбесіди, ментори й корисні ресурси.", topics: 842 },
  { id: "projects", name: "Проєкти та колаборації", description: "Пошук команд, відкриті проєкти, демонстрації.", topics: 612 },
];

const discussions: readonly HubDiscussion[] = [
  { id: "d1", title: "Оптимізація в Next.js 16: що нового і як мігрувати", category: "Розробка", author: "Олена Коваль", replies: 24, when: "сьогодні, 14:20" },
  { id: "d2", title: "Кешування в NestJS: практичні стратегії", category: "Розробка", author: "Ігор Шевчук", replies: 16, when: "сьогодні, 11:47" },
  { id: "d3", title: "Як структурувати модульний моноліт без болю", category: "Архітектура", author: "Марта Бойко", replies: 12, when: "вчора, 22:10" },
  { id: "d4", title: "Шукаю команду для open-source інструмента", category: "Проєкти", author: "Андрій Мельник", replies: 8, when: "вчора, 18:06" },
];

const routine: HubAnnouncement = {
  id: "a-routine",
  tone: "info",
  label: "Новини спільноти",
  title: "Оновлено правила публікації тем",
  text: "Перед створенням теми перегляньте короткий опис розділів: так відповіді з'являтимуться швидше.",
};

const important: HubAnnouncement = {
  id: "a-important",
  tone: "warning",
  label: "Важливо",
  title: "Планові роботи у суботу, 02:00–03:00",
  text: "Форум буде доступний лише для читання. Чернетки зберігаються автоматично.",
  actionLabel: "Докладніше",
};

const longAnnouncement: HubAnnouncement = {
  id: "a-long",
  tone: "warning",
  label: "Важливо",
  title: "Планові роботи з перенесення інфраструктури спільноти та міграції сховища вкладень на нову платформу",
  text: "Протягом вікна обслуговування форум працюватиме лише в режимі читання, а завантаження файлів буде тимчасово недоступним. Усі незбережені чернетки зберігаються у вашому браузері автоматично, тому після завершення робіт ви зможете продовжити з того самого місця без втрати тексту. Якщо ви помітите проблеми після відновлення, повідомте про це в розділі підтримки.",
  actionLabel: "Прочитати повний план робіт",
};

const member: HubViewer = { name: "Олена", role: "Учасниця" };
const longMember: HubViewer = { name: "Олександра-Вікторія Прокопенко-Мельниченко", role: "Автор і модератор розділу" };

const longDiscussions: readonly HubDiscussion[] = [
  { id: "l1", title: "Як мігрувати великий моноліт на модульну архітектуру поступово, не зупиняючи випуск нових функцій і не втрачаючи узгодженості даних між командами", category: "Архітектура та проєктування систем", author: "Олександра-Вікторія Прокопенко-Мельниченко", replies: 148, when: "сьогодні, 09:14" },
  ...discussions.slice(0, 2),
];

export function getScenario(id: string): HubScenario {
  switch (id) {
    case "announcement": return { viewer: member, announcement: important, categories, discussions };
    case "no-announcement": return { viewer: member, announcement: null, categories, discussions };
    case "guest": return { viewer: null, announcement: routine, categories, discussions };
    case "long-content": return { viewer: longMember, announcement: longAnnouncement, categories: categories.map((c, i) => (i === 0 ? { ...c, name: "Розробка, інструменти та інженерні практики щоденної роботи команд", description: `${c.description} Тут також обговорюють складні випадки, які не вкладаються в один короткий опис розділу.` } : c)), discussions: longDiscussions };
    default: return { viewer: member, announcement: routine, categories, discussions };
  }
}

export const moduleNav = [
  { id: "forum", label: "Форум", current: true },
  { id: "members", label: "Учасники" },
  { id: "activity", label: "Активність" },
  { id: "following", label: "Мої підписки" },
  { id: "bookmarks", label: "Закладки" },
] as const;

export const globalNav = [
  { id: "home", label: "Головна" },
  { id: "community", label: "Спільнота", current: true },
  { id: "academy", label: "Академія" },
  { id: "resources", label: "Ресурси" },
] as const;
