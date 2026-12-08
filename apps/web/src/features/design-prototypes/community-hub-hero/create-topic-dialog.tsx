"use client";

/** Demonstration dialog for the main CTA. Local state only: nothing is created, requested or saved. */
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import type { HubCategory, HubViewer } from "./fixtures";

export function CreateTopicDialog({ viewer, categories, trigger, onSubmitted }: { viewer: HubViewer | null; categories: readonly HubCategory[]; trigger: ReactNode; onSubmitted: (title: string) => void }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState(categories[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const reset = () => { setTitle(""); setBody(""); setCategory(categories[0]?.id ?? ""); };

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) reset(); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        {viewer ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => { event.preventDefault(); if (!title.trim()) return; onSubmitted(title.trim()); setOpen(false); reset(); }}
          >
            <DialogHeader>
              <DialogTitle>Створити тему</DialogTitle>
              <DialogDescription>Демонстрація: тему не буде збережено або опубліковано.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="hub-topic-category" className="text-sm font-medium">Розділ</label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id="hub-topic-category" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{categories.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="hub-topic-title" className="text-sm font-medium">Заголовок</label>
              <Input id="hub-topic-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Про що ви хочете поговорити?" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="hub-topic-body" className="text-sm font-medium">Зміст</label>
              <Textarea id="hub-topic-body" value={body} onChange={(event) => setBody(event.target.value)} rows={4} />
            </div>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">Скасувати</Button></DialogClose>
              <Button type="submit" disabled={!title.trim()}>Опублікувати (демо)</Button>
            </DialogFooter>
          </form>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Увійдіть, щоб створити тему</DialogTitle>
              <DialogDescription>Гості можуть читати обговорення. Щоб створювати теми й відповідати, потрібен обліковий запис. Це демонстраційний стан.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">Закрити</Button></DialogClose>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
