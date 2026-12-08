"use client";

/**
 * Community Hub — Hero & Welcome (design study, Draft). Composes shared UI components and local fixtures only:
 * no production containers, no data access, nothing persisted. Scenario state is keyed so switching scenarios
 * always starts from a clean local state.
 */
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import type { PrototypeProps } from "../types";
import { Breadcrumbs, Navbar, Sidebar, Toolbar } from "./app-shell-context";
import { getScenario } from "./fixtures";
import { CategoryList, CommunityInfo, RecentDiscussions } from "./hub-content";
import { WelcomeBanner } from "./welcome-banner";

function CommunityHubHero({ scenario }: PrototypeProps) {
  const data = getScenario(scenario);
  const [notice, setNotice] = useState("");

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground" data-scenario={scenario}>
      <Navbar viewer={data.viewer} notify={setNotice} />
      <div className="flex min-w-0 flex-1">
        <Sidebar notify={setNotice} />
        <main className="mx-auto flex min-w-0 w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
          <div className="flex items-center gap-3">
            <Breadcrumbs trail={["Спільнота", "Форум"]} />
            <p className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground" aria-live="polite" data-testid="hub-notice">{notice}</p>
            <Toolbar>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button type="button" variant="outline" size="sm">Дії</Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setNotice("Позначено всі як прочитані (демонстрація)")}>Позначити все прочитаним</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setNotice("Підписку оновлено (демонстрація)")}>Підписатися на розділ</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </Toolbar>
          </div>

          <WelcomeBanner viewer={data.viewer} announcement={data.announcement} categories={data.categories} notify={setNotice} />

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
            <div className="flex min-w-0 flex-col gap-4">
              <RecentDiscussions discussions={data.discussions} />
              <CategoryList categories={data.categories} />
            </div>
            <CommunityInfo />
          </div>
        </main>
      </div>
    </div>
  );
}

export default function CommunityHubHeroPrototype({ scenario }: PrototypeProps) {
  return <CommunityHubHero key={scenario} scenario={scenario} />;
}
