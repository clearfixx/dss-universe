/**
 * Navigation CONFIGURATION for the prototype's App Shell context. One Sidebar component renders whichever module
 * is active from this data. Labels of modules other than Community Hub are illustrative (see the spec, "Deviations");
 * the production registry is `components/shell/shell-navigation.ts`, which the prototype must not import.
 */
import {
  Activity, Bell, BookOpen, Bookmark, Code2, Compass, Download, FileText, GraduationCap, House, LayoutDashboard,
  LayoutGrid, Layers, MessageSquare, MessagesSquare, PenLine, ShieldCheck, Users, type LucideIcon,
} from "lucide-react";

import type { HubRole } from "./fixtures";

export type ModuleId = "mission-control" | "community-hub" | "research-lab" | "academy" | "newsroom" | "downloads" | "command-deck";
export type ModuleAccess = "all" | "session" | "admin";

export type ShellModule = Readonly<{ id: ModuleId; label: string; icon: LucideIcon; slot: "primary" | "more"; access: ModuleAccess }>;

export const SHELL_MODULES: readonly ShellModule[] = [
  { id: "mission-control", label: "Mission Control", icon: Compass, slot: "primary", access: "session" },
  { id: "community-hub", label: "Community Hub", icon: MessagesSquare, slot: "primary", access: "all" },
  { id: "research-lab", label: "Research Lab", icon: BookOpen, slot: "primary", access: "all" },
  { id: "academy", label: "Academy", icon: GraduationCap, slot: "primary", access: "all" },
  { id: "newsroom", label: "Newsroom", icon: PenLine, slot: "more", access: "session" },
  { id: "downloads", label: "Downloads", icon: Download, slot: "more", access: "all" },
  { id: "command-deck", label: "Command Deck", icon: LayoutDashboard, slot: "more", access: "admin" },
];

export function canSeeModule(module: ShellModule, role: HubRole): boolean {
  if (module.access === "all") return true;
  if (module.access === "session") return role !== "guest";
  return role === "admin";
}

export function visibleModules(role: HubRole): readonly ShellModule[] {
  return SHELL_MODULES.filter((module) => canSeeModule(module, role));
}

export type SideTarget = "top" | "discussions" | "categories" | "moderation" | "online" | "demo";
export type SideAccess = "all" | "session" | "moderator";
export type SideItem = Readonly<{ id: string; label: string; icon: LucideIcon; access: SideAccess; target: SideTarget; count?: "unread" | "online" | "moderation" }>;
export type SideGroup = Readonly<{ id: string; title: string; items: readonly SideItem[] }>;
export type SideSection = Readonly<{ id: string; label: string; icon: LucideIcon; children: readonly string[] }>;

export const HUB_GROUPS: readonly SideGroup[] = [
  {
    id: "hub",
    title: "Community Hub",
    items: [
      { id: "overview", label: "Огляд", icon: House, access: "all", target: "top" },
      { id: "discussions", label: "Обговорення", icon: MessageSquare, access: "all", target: "discussions" },
      { id: "categories", label: "Категорії", icon: LayoutGrid, access: "all", target: "categories" },
      { id: "events", label: "Події", icon: Activity, access: "all", target: "demo" },
      { id: "unread", label: "Непрочитані", icon: Bell, access: "all", target: "discussions", count: "unread" },
      { id: "following", label: "Мої підписки", icon: Bookmark, access: "session", target: "demo" },
      { id: "bookmarks", label: "Закладки", icon: Bookmark, access: "session", target: "demo" },
    ],
  },
  {
    id: "community",
    title: "Спільнота",
    items: [
      { id: "members", label: "Учасники", icon: Users, access: "all", target: "demo" },
      { id: "online", label: "Учасники онлайн", icon: Users, access: "all", target: "online", count: "online" },
      { id: "ranking", label: "Рейтинг учасників", icon: Activity, access: "all", target: "demo" },
      { id: "moderation", label: "Модерація", icon: ShieldCheck, access: "moderator", target: "moderation", count: "moderation" },
    ],
  },
];

export const HUB_SECTIONS: readonly SideSection[] = [
  { id: "dev", label: "Розробка", icon: Code2, children: ["Загальне", "Next.js", "React", "TypeScript", "Backend"] },
  { id: "product", label: "Продукт", icon: Layers, children: ["Ідеї", "Архітектура"] },
  { id: "community", label: "Спільнота", icon: Users, children: ["Знайомства", "Події"] },
  { id: "learning", label: "Навчання", icon: GraduationCap, children: ["Гайди", "Кар'єра"] },
];

/** Illustrative sidebars of the other modules; they show the module switch without building those screens. */
export const OTHER_MODULE_ITEMS: Readonly<Record<Exclude<ModuleId, "community-hub">, readonly string[]>> = {
  "mission-control": ["Огляд", "Моя активність", "Сповіщення"],
  "research-lab": ["Огляд", "Дослідження", "Напрями", "Мої проєкти", "Збережені", "Дослідники", "Рецензування", "Публікації"],
  academy: ["Огляд", "Каталог курсів", "Моє навчання", "Навчальні напрями", "Збережені", "Мій прогрес", "Досягнення"],
  newsroom: ["Огляд", "Публікації", "Категорії", "Збережені", "Створити матеріал", "Мої матеріали", "Редакційний центр", "Заплановані"],
  downloads: ["Огляд", "Каталог", "Мої завантаження"],
  "command-deck": ["Огляд", "Користувачі", "Модерація", "Налаштування"],
};

export const OTHER_MODULE_ICONS: readonly LucideIcon[] = [House, LayoutGrid, FileText, Bookmark, Users, Activity, ShieldCheck, FileText];

export function canSeeSideItem(item: SideItem, role: HubRole): boolean {
  if (item.access === "all") return true;
  if (item.access === "session") return role !== "guest";
  return role === "admin";
}
