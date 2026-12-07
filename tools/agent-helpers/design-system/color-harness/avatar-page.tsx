"use client";

// Temporary acceptance harness (never shipped): copy to apps/web/src/app/ds-avatar-harness/page.tsx, then delete the copy.
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { DesignScope } from "@/components/ui/design-scope";

const svg = (c: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${c}"/><circle cx="32" cy="26" r="12" fill="#fff" opacity=".8"/></svg>`)}`;
const photos = [{ id: "1", name: "Олена Іваненко", imageUrl: svg("#2563eb") }, { id: "2", name: "Petro Sydorenko", imageUrl: svg("#16a34a") }, { id: "3", name: "Марія", imageUrl: svg("#9333ea") }];
const mixed = [photos[0], { id: "m", name: "Іван Петренко-Коваленко Другий" }, { id: "x", name: "Broken Image", imageUrl: "http://localhost:1/nope.png" }, { id: "y", name: "Zed" }, { id: "z", name: "Q" }];
const surfaces = [["canvas", "bg-background"], ["card", "bg-card"], ["muted", "bg-muted"], ["overlay", "bg-popover"]] as const;

function Block({ id }: { id: "legacy" | "v1" | "kanagawa" }) {
  const body = (
    <div className="space-y-3 rounded-lg bg-background p-3 text-foreground" data-block={id}>
      {surfaces.map(([surface, bg]) => (
        <div key={surface} className={`flex flex-wrap items-center gap-4 rounded-lg p-3 ${bg}`} data-surface={surface}>
          {(["sm", "default", "lg"] as const).map((size) => <AvatarGroup key={size} id={`${id}-${surface}-${size}`} size={size} surface={surface} members={mixed} max={3} />)}
          <AvatarGroup id={`${id}-${surface}-photos`} surface={surface} members={photos} />
        </div>
      ))}
      <div className="w-24 overflow-hidden rounded-lg bg-card p-2"><AvatarGroup id={`${id}-narrow`} surface="card" members={mixed} max={5} /></div>
      <div className="rounded-lg bg-card p-2"><AvatarGroup id={`${id}-huge`} surface="card" members={Array.from({ length: 1300 }, (_, i) => ({ id: String(i), name: `User ${i}` }))} /></div>
      <div className="flex gap-3 rounded-lg bg-card p-2">
        <Avatar id={`${id}-standalone`}><AvatarImage src={svg("#2563eb")} alt="" /><AvatarFallback>ОІ</AvatarFallback></Avatar>
        <Avatar id={`${id}-standalone-fb`}><AvatarFallback>ОІ</AvatarFallback></Avatar>
      </div>
    </div>
  );
  return id === "legacy" ? body : <DesignScope revision={id}>{body}</DesignScope>;
}

export default function Page() {
  return <div className="grid gap-4 p-6 lg:grid-cols-3"><Block id="legacy" /><Block id="v1" /><Block id="kanagawa" /></div>;
}
