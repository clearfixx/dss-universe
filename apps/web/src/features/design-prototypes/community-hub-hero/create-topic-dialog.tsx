"use client";

/** Demonstration composer for the primary action. Local state only: nothing is created, requested or saved. */
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import type { HubCategory } from "./fixtures";

export function CreateTopicDialog({ open, onOpenChange, categories, onSubmit, onCloseAutoFocus }: { onCloseAutoFocus: (event: Event) => void; open: boolean; onOpenChange: (open: boolean) => void; categories: readonly HubCategory[]; onSubmit: (title: string) => void }) {
  const [category, setCategory] = useState(categories[0]?.id ?? "");
  const [kind, setKind] = useState("question");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState(false);

  const reset = () => { setTitle(""); setBody(""); setCategory(categories[0]?.id ?? ""); setKind("question"); setPreview(false); };
  const ready = title.trim() !== "" && body.trim() !== "";

  return (
    <Dialog open={open} onOpenChange={(next) => { onOpenChange(next); if (!next) reset(); }}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); if (!ready) return; onSubmit(title.trim()); onOpenChange(false); reset(); }}>
          <DialogHeader>
            <DialogTitle>Створити нову тему</DialogTitle>
            <DialogDescription>Демонстраційна форма, без збереження на сервері.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="hub-topic-category" className="text-sm font-medium">Розділ</label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="hub-topic-category" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{categories.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="hub-topic-kind" className="text-sm font-medium">Тип теми</label>
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger id="hub-topic-kind" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="question">Питання</SelectItem><SelectItem value="discussion">Обговорення</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="hub-topic-title" className="text-sm font-medium">Заголовок</label>
            <Input id="hub-topic-title" value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} placeholder="Коротко й зрозуміло" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="hub-topic-body" className="text-sm font-medium">Зміст</label>
            <Textarea id="hub-topic-body" value={body} onChange={(event) => setBody(event.target.value)} rows={4} placeholder="Поділіться досвідом…" />
          </div>
          {preview && <div className="rounded-lg bg-muted p-3 text-sm wrap-anywhere whitespace-pre-wrap" data-testid="hub-topic-preview"><strong>{title}</strong>{"\n\n"}{body}</div>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPreview((value) => !value)}>Попередній перегляд</Button>
            <DialogClose asChild><Button type="button" variant="ghost">Скасувати</Button></DialogClose>
            <Button type="submit" disabled={!ready}>Створити (демо)</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
