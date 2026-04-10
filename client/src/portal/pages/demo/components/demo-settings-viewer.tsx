// Mirrors: otto-job-tracker/client/src/components/settings-modal.tsx (rendering sections only)
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { getColorForBadge } from "@/lib/default-colors";
import { useDemoContext } from "../demo-context";
import type { DemoCustomItem, DemoCustomColumn } from "../demo-types";

function ColorPill({ item }: { item: DemoCustomItem }) {
  const style = item.hsl ? getColorForBadge(item.hsl) : getColorForBadge(item.color);
  return (
    <div className="flex items-center gap-2 p-2.5 bg-card border border-border rounded-lg">
      <span
        className="w-4 h-4 rounded shrink-0 border border-border/50"
        style={{ backgroundColor: item.color }}
      />
      <span className="text-sm font-medium">{item.label}</span>
      <Badge className="ml-auto border-0 text-xs" style={{ backgroundColor: style.background, color: style.text }}>
        Preview
      </Badge>
    </div>
  );
}

function ColumnItem({ col }: { col: DemoCustomColumn }) {
  return (
    <div className="flex items-center gap-3 p-2.5 bg-card border border-border rounded-lg">
      <div className="flex-1 min-w-0">
        <span className="text-sm font-medium">{col.name}</span>
        <span className="text-xs text-muted-foreground ml-2 capitalize">({col.type})</span>
      </div>
      {col.type === "select" && col.options && (
        <span className="text-xs text-muted-foreground truncate max-w-[200px]">
          {col.options.join(", ")}
        </span>
      )}
      <Badge variant={col.active ? "default" : "secondary"} className="text-[10px]">
        {col.active ? "Active" : "Inactive"}
      </Badge>
    </div>
  );
}

export default function DemoSettingsViewer() {
  const { officeSettings } = useDemoContext();
  const { customStatuses, customJobTypes, customOrderDestinations, customColumns } = officeSettings;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Office Settings</h2>
        <p className="text-sm text-muted-foreground">
          Customize statuses, job types, destinations, and columns to match your workflow
        </p>
      </div>

      <Tabs defaultValue="statuses" className="w-full">
        <TabsList className="grid w-full grid-cols-4 h-10">
          <TabsTrigger value="statuses">Statuses</TabsTrigger>
          <TabsTrigger value="jobTypes">Job Types</TabsTrigger>
          <TabsTrigger value="destinations">Destinations</TabsTrigger>
          <TabsTrigger value="columns">Columns</TabsTrigger>
        </TabsList>

        <TabsContent value="statuses" className="mt-4 space-y-2">
          <p className="text-sm text-muted-foreground mb-3">
            Define the stages of your optical order workflow. Each status has a color for easy visual identification.
          </p>
          {customStatuses.map((s) => <ColorPill key={s.id} item={s} />)}
        </TabsContent>

        <TabsContent value="jobTypes" className="mt-4 space-y-2">
          <p className="text-sm text-muted-foreground mb-3">
            Categorize orders by type — contacts, glasses, sunglasses, or any custom type your office needs.
          </p>
          {customJobTypes.map((t) => <ColorPill key={t.id} item={t} />)}
        </TabsContent>

        <TabsContent value="destinations" className="mt-4 space-y-2">
          <p className="text-sm text-muted-foreground mb-3">
            Track which lab or supplier each order is sent to.
          </p>
          {customOrderDestinations.map((d) => <ColorPill key={d.id} item={d} />)}
        </TabsContent>

        <TabsContent value="columns" className="mt-4 space-y-2">
          <p className="text-sm text-muted-foreground mb-3">
            Add custom columns to track any additional info your office needs — frame descriptions, suppliers, and more.
          </p>
          {customColumns.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No custom columns configured.</p>
          ) : (
            customColumns.map((c) => <ColumnItem key={c.id} col={c} />)
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
