"use client";

import { useState } from "react";
import { Toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle, EmptyState, EmptyStateDescription, EmptyStateTitle, ErrorState, LoadingState, Skeleton, Spinner } from "@/components/ui/feedback";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const variants = ["default", "secondary", "outline", "ghost", "link", "success", "warning", "info", "destructive"] as const;
const tones = ["default", "success", "warning", "info", "destructive"] as const;

export function DataSamples() {
  const [tags, setTags] = useState(["Design", "Frontend"]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Badges and avatars</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">{variants.map((variant) => <Badge key={variant} variant={variant}>{variant}</Badge>)}</div>
          <Separator />
          <div className="flex flex-wrap gap-2">{tags.map((tag) => <Tag key={tag} removeLabel={`Remove ${tag}`} onRemove={() => setTags((previous) => previous.filter((item) => item !== tag))}>{tag}</Tag>)}<Tag>Read only</Tag></div>
          <Separator />
          <AvatarGroup><Avatar size="sm"><AvatarFallback>DS</AvatarFallback></Avatar><Avatar><AvatarFallback>UI</AvatarFallback></Avatar><Avatar size="lg"><AvatarFallback>UX</AvatarFallback></Avatar><AvatarGroupCount>+2</AvatarGroupCount></AvatarGroup>
        </CardContent>
        <CardFooter className="text-xs text-muted-foreground">Card footer surface</CardFooter>
      </Card>
      <Card>
        <CardHeader><CardTitle>Table</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableCaption>Illustrative service states — not live telemetry.</TableCaption>
            <TableHeader><TableRow><TableHead>Service</TableHead><TableHead>State</TableHead></TableRow></TableHeader>
            <TableBody>
              <TableRow><TableCell>Example API</TableCell><TableCell><Badge variant="success">Ready</Badge></TableCell></TableRow>
              <TableRow data-state="selected"><TableCell>Example storage</TableCell><TableCell><Badge variant="warning">Pending</Badge></TableCell></TableRow>
              <TableRow><TableCell>Example worker</TableCell><TableCell><Badge variant="destructive">Error</Badge></TableCell></TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export function FeedbackSamples() {
  const [retried, setRetried] = useState(false);
  const [toast, setToast] = useState(false);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Alerts</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {tones.map((tone) => <Alert key={tone} variant={tone}><AlertTitle>{tone}</AlertTitle><AlertDescription>Static example of a {tone} message.</AlertDescription></Alert>)}
        </CardContent>
      </Card>
      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle>Toast preview</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Button type="button" variant="outline" onClick={() => setToast(true)}>Show example toast</Button>
            {toast && <Toast tone="success" dismissLabel="Dismiss example toast" onDismiss={() => setToast(false)}>Example saved successfully</Toast>}
          </CardContent>
        </Card>
        <ErrorState>
          <p className="font-medium text-destructive-soft">Example request failed</p>
          <p className="text-muted-foreground">This is a local error preview, not a service outage.</p>
          <Button type="button" variant="outline" onClick={() => setRetried(true)}>Retry example</Button>
          {retried && <p role="status">Example retry completed</p>}
        </ErrorState>
        <EmptyState><EmptyStateTitle>No demo records</EmptyStateTitle><EmptyStateDescription>This is the empty-state preview.</EmptyStateDescription></EmptyState>
        <Card>
          <CardHeader><CardTitle>Loading example</CardTitle></CardHeader>
          <CardContent className="space-y-2"><div role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner />Loading preview</div><p className="text-xs text-muted-foreground">Example progress: 65%</p><Progress aria-label="Example progress" value={65} /><Progress aria-label="Indeterminate progress" /></CardContent>
          <CardContent><LoadingState aria-label="Example loading state">{[1, 2, 3].map((row) => <div key={row} className="flex items-center gap-3"><Skeleton className="size-9 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-3 w-2/3" /><Skeleton className="h-2 w-1/2" /></div></div>)}</LoadingState></CardContent>
        </Card>
      </div>
    </div>
  );
}
