import { AvatarGroup, type AvatarGroupMember } from "@/components/ui/avatar-group";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// Offline sample photos: tiny SVG data URIs (no network, no real people).
const photo = (hue: number, shape: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="hsl(${hue} 35% 38%)"/>${shape}</svg>`)}`;
const head = "<circle cx='32' cy='26' r='11' fill='hsl(30 30% 80%)'/><rect x='14' y='40' width='36' height='30' rx='14' fill='hsl(30 30% 80%)'/>";

const named = (names: string[]): AvatarGroupMember[] => names.map((name, index) => ({ id: `${name}-${index}`, name }));
const photos: AvatarGroupMember[] = [
  { id: "p1", name: "Олена Іваненко", imageUrl: photo(260, head) },
  { id: "p2", name: "Petro Shevchenko", imageUrl: photo(190, head) },
  { id: "p3", name: "Марія Коваль", imageUrl: photo(330, head) },
  { id: "p4", name: "John Smith", imageUrl: photo(40, head) },
  { id: "p5", name: "Ірина Мельник", imageUrl: photo(140, head) },
];
const initials = named(["Олена Іваненко", "Petro Shevchenko", "Марія Коваль", "John Smith", "Ірина Мельник"]);
const mixed: AvatarGroupMember[] = [photos[0], initials[1], photos[2], initials[3], photos[4]];

export function AvatarGroupSamples() {
  return (
    <Card>
      <CardHeader><CardTitle>Avatar group</CardTitle></CardHeader>
      <CardContent className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        <div className="space-y-2"><p className="text-xs text-muted-foreground">Three avatars</p><AvatarGroup members={initials.slice(0, 3)} surface="card" /></div>
        <div className="space-y-2"><p className="text-xs text-muted-foreground">Overflow +2 (five members, max 3)</p><AvatarGroup members={initials} surface="card" /></div>
        <div className="space-y-2"><p className="text-xs text-muted-foreground">Photos</p><AvatarGroup members={photos} surface="card" /></div>
        <div className="space-y-2"><p className="text-xs text-muted-foreground">Initials</p><AvatarGroup members={initials.slice(0, 3)} surface="card" /></div>
        <div className="space-y-2"><p className="text-xs text-muted-foreground">Mixed photos and initials</p><AvatarGroup members={mixed} surface="card" /></div>
        <div className="space-y-2"><p className="text-xs text-muted-foreground">One avatar</p><AvatarGroup members={initials.slice(0, 1)} surface="card" /></div>
        <div className="space-y-2"><p className="text-xs text-muted-foreground">Large overflow (1 234 members)</p><AvatarGroup members={Array.from({ length: 1237 }, (_, index) => ({ id: `m${index}`, name: `Member ${index}` }))} surface="card" /></div>
        <div className="space-y-2"><p className="text-xs text-muted-foreground">Sizes: 24 / 32 / 40 px</p><div className="flex items-center gap-4"><AvatarGroup members={initials} size="sm" surface="card" /><AvatarGroup members={initials} surface="card" /><AvatarGroup members={initials} size="lg" surface="card" /></div></div>
        <div className="space-y-2 sm:col-span-2 xl:col-span-3">
          <p className="text-xs text-muted-foreground">On semantic surfaces: the 2px ring takes the colour of the parent surface</p>
          <div className="grid gap-3 sm:grid-cols-4">
            {([["canvas", "bg-background"], ["card", "bg-card"], ["muted", "bg-muted"], ["overlay", "bg-popover"]] as const).map(([surface, background]) => (
              <div key={surface} className={`flex items-center justify-between gap-3 rounded-lg border border-border p-3 ${background}`}><span className="text-xs text-muted-foreground">{surface}</span><AvatarGroup members={mixed} surface={surface} /></div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
