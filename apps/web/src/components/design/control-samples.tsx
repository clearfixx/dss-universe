"use client";

import { useState } from "react";
import { Plus, Search, Settings, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Label, NativeSelect, Radio, Switch } from "@/components/ui/choice-fields";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const variants = ["default", "secondary", "outline", "ghost", "destructive", "destructive-solid", "link"] as const;
const sizes = ["xs", "sm", "default", "lg"] as const;

export function ControlSamples() {
  const [clicks, setClicks] = useState(0);
  const [submitted, setSubmitted] = useState(false);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Buttons</CardTitle></CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2"><h3 className="text-sm font-medium">Variants</h3><div className="flex flex-wrap gap-2">{variants.map((variant) => <Button key={variant} type="button" variant={variant} onClick={() => setClicks((count) => count + 1)}>{variant}</Button>)}</div></div>
          <div className="space-y-2"><h3 className="text-sm font-medium">Sizes</h3><div className="flex flex-wrap items-center gap-2">{sizes.map((size) => <Button key={size} type="button" size={size} variant="outline" onClick={() => setClicks((count) => count + 1)}>{size}</Button>)}</div></div>
          <div className="space-y-2"><h3 className="text-sm font-medium">Icon buttons</h3><div className="flex flex-wrap items-center gap-2"><Button type="button" size="icon" aria-label="Add demo item" onClick={() => setClicks((count) => count + 1)}><Plus aria-hidden="true" /></Button><Button type="button" variant="outline" size="icon" aria-label="Search demo" onClick={() => setClicks((count) => count + 1)}><Search aria-hidden="true" /></Button><Button type="button" variant="ghost" size="icon" aria-label="Settings demo" onClick={() => setClicks((count) => count + 1)}><Settings aria-hidden="true" /></Button><Button type="button" variant="destructive" size="icon" aria-label="Delete demo" onClick={() => setClicks((count) => count + 1)}><Trash2 aria-hidden="true" /></Button><Button type="button" variant="outline" size="icon-xs" aria-label="Extra small icon demo" onClick={() => setClicks((count) => count + 1)}><Plus aria-hidden="true" /></Button><Button type="button" variant="outline" size="icon-sm" aria-label="Small icon demo" onClick={() => setClicks((count) => count + 1)}><Plus aria-hidden="true" /></Button><Button type="button" variant="outline" size="icon-lg" aria-label="Large icon demo" onClick={() => setClicks((count) => count + 1)}><Plus aria-hidden="true" /></Button></div></div>
          <div className="space-y-2"><h3 className="text-sm font-medium">Interactive states</h3><p className="text-xs text-muted-foreground">Hover, press or use Tab to inspect keyboard focus.</p><div className="flex flex-wrap gap-2"><Button type="button" onClick={() => setClicks((count) => count + 1)}>Save changes</Button><Button type="button" variant="outline" onClick={() => setClicks((count) => count + 1)}>Cancel</Button><Button disabled>Disabled</Button></div></div>
          <p role="status" className="text-xs text-muted-foreground">Local button clicks: {clicks}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Form controls</CardTitle></CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); setSubmitted(true); }}>
            <div className="space-y-1"><Label htmlFor="kit-name">Name</Label><Input id="kit-name" name="name" placeholder="Demo name" required aria-describedby="kit-name-help" /><p id="kit-name-help" className="text-xs text-muted-foreground">Use a display name for this local example.</p></div>
            <div className="space-y-1"><Label htmlFor="kit-invalid">Invalid field</Label><Input id="kit-invalid" aria-invalid="true" aria-describedby="kit-invalid-help" defaultValue="Invalid value" /><p id="kit-invalid-help" className="text-xs text-destructive-soft">Example validation error.</p></div>
            <div className="space-y-1"><Label htmlFor="kit-disabled">Disabled field</Label><Input id="kit-disabled" disabled defaultValue="Unavailable" /></div>
            <div className="space-y-1"><Label htmlFor="kit-description">Description</Label><Textarea id="kit-description" name="description" placeholder="Sample description" /></div>
            <div className="space-y-1"><Label htmlFor="kit-sort">Sort</Label><Select name="sort" defaultValue="new"><SelectTrigger id="kit-sort" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="new">Newest</SelectItem><SelectItem value="old">Oldest</SelectItem><SelectItem value="unavailable" disabled>Unavailable</SelectItem></SelectContent></Select></div>
            <div className="space-y-1"><Label htmlFor="kit-native">Native select</Label><NativeSelect id="kit-native" name="native" defaultValue="a" className="w-full"><option value="a">Option A</option><option value="b">Option B</option></NativeSelect></div>
            <div className="space-y-1"><Label htmlFor="kit-select-invalid">Invalid select</Label><Select name="invalid-sort" defaultValue="new"><SelectTrigger id="kit-select-invalid" aria-invalid="true" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="new">Newest</SelectItem><SelectItem value="old">Oldest</SelectItem></SelectContent></Select></div>
            <div className="space-y-1"><Label htmlFor="kit-select-disabled">Disabled select</Label><Select name="disabled-sort" defaultValue="new" disabled><SelectTrigger id="kit-select-disabled" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="new">Newest</SelectItem></SelectContent></Select></div>
            <div className="space-y-1"><Label htmlFor="kit-textarea-invalid">Invalid description</Label><Textarea id="kit-textarea-invalid" aria-invalid="true" defaultValue="Invalid value" /></div>
            <fieldset className="space-y-3 border-t border-border pt-4"><legend className="text-sm font-medium">Selection controls</legend><Label className="flex items-center gap-3"><Checkbox name="notify" defaultChecked /> Notifications</Label><Label className="flex items-center gap-3"><Checkbox disabled /> Disabled option</Label>
            <fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">Visibility</legend><Label className="flex items-center gap-2"><Radio name="visibility" value="public" defaultChecked /> Public</Label><Label className="flex items-center gap-2"><Radio name="visibility" value="private" /> Private</Label></fieldset>
            <Label className="flex items-center gap-3"><Switch name="digest" /> Digest</Label></fieldset>
            <Button type="submit">Submit preview</Button>
            {submitted && <p role="status" className="text-sm text-success">Local preview submitted. No data saved.</p>}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
