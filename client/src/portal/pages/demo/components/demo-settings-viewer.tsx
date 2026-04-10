// Mirrors: otto-job-tracker/client/src/components/settings-modal.tsx (rendering sections only)
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus } from "lucide-react";
import { getColorForBadge, getNextAvailableColor, hexToHSL } from "@/lib/default-colors";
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

// ── Add Item Modal (statuses, types, destinations) ───────
function AddItemModal({
  open, onOpenChange, typeLabel, existingColors, onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  typeLabel: string;
  existingColors: string[];
  onAdd: (item: { id: string; label: string; color: string; hsl: string; order: number }) => void;
}) {
  const suggested = getNextAvailableColor(existingColors);
  const [label, setLabel] = useState("");
  const [color, setColor] = useState(suggested.hex);

  const handleSubmit = () => {
    if (!label.trim()) return;
    onAdd({
      id: `custom_${Date.now()}`,
      label: label.trim(),
      color,
      hsl: hexToHSL(color),
      order: 999,
    });
    setLabel("");
    setColor(getNextAvailableColor([...existingColors, color]).hex);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" onClick={(e) => e.stopPropagation()}>
        <DialogHeader>
          <DialogTitle>Add {typeLabel}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <Label className="text-sm font-medium">Name</Label>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={`Enter ${typeLabel.toLowerCase()} name`}
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && label.trim() && handleSubmit()}
            />
          </div>
          <div>
            <Label className="text-sm font-medium">Color</Label>
            <div className="flex items-center gap-3 mt-1">
              <label
                className="w-10 h-10 rounded-lg cursor-pointer border border-border shadow-sm"
                style={{ backgroundColor: color }}
              >
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="absolute opacity-0 w-0 h-0"
                />
              </label>
              <span className="text-sm text-muted-foreground">{color}</span>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!label.trim()}>Add {typeLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Add Column Modal ─────────────────────────────────────
function AddColumnModal({
  open, onOpenChange, onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (col: { id: string; name: string; type: "text" | "select" | "number" | "date"; options?: string[] }) => void;
}) {
  const [name, setName] = useState("");
  const [colType, setColType] = useState<"text" | "select" | "number" | "date">("text");
  const [options, setOptions] = useState("");

  const handleSubmit = () => {
    if (!name.trim()) return;
    const col: any = { id: `col_${Date.now()}`, name: name.trim(), type: colType };
    if (colType === "select" && options.trim()) {
      col.options = options.split("\n").map((o: string) => o.trim()).filter(Boolean);
    }
    onAdd(col);
    setName("");
    setColType("text");
    setOptions("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" onClick={(e) => e.stopPropagation()}>
        <DialogHeader>
          <DialogTitle>Add Column</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <Label className="text-sm font-medium">Column Name</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter column name"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && name.trim() && handleSubmit()}
            />
          </div>
          <div>
            <Label className="text-sm font-medium">Column Type</Label>
            <Select value={colType} onValueChange={(v) => setColType(v as any)}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="text">Text</SelectItem>
                <SelectItem value="number">Number</SelectItem>
                <SelectItem value="date">Date</SelectItem>
                <SelectItem value="select">Select (dropdown)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {colType === "select" && (
            <div>
              <Label className="text-sm font-medium">Options (one per line)</Label>
              <Textarea
                value={options}
                onChange={(e) => setOptions(e.target.value)}
                placeholder={"Option 1\nOption 2\nOption 3"}
                rows={4}
                className="mt-1"
              />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!name.trim()}>Add Column</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Main Component ───────────────────────────────────────
export default function DemoSettingsViewer() {
  const { officeSettings, dispatch } = useDemoContext();
  const { customStatuses, customJobTypes, customOrderDestinations, customColumns } = officeSettings;

  const [addModal, setAddModal] = useState<"statuses" | "jobTypes" | "destinations" | null>(null);
  const [addColumnOpen, setAddColumnOpen] = useState(false);

  const typeLabels: Record<string, string> = { statuses: "Status", jobTypes: "Job Type", destinations: "Destination" };

  const handleAddItem = (item: { id: string; label: string; color: string; hsl: string; order: number }) => {
    if (addModal === "statuses") dispatch({ type: "ADD_CUSTOM_STATUS", item });
    else if (addModal === "jobTypes") dispatch({ type: "ADD_CUSTOM_JOB_TYPE", item });
    else if (addModal === "destinations") dispatch({ type: "ADD_CUSTOM_DESTINATION", item });
  };

  const existingColors = addModal === "statuses"
    ? customStatuses.map((s) => s.color)
    : addModal === "jobTypes"
      ? customJobTypes.map((t) => t.color)
      : customOrderDestinations.map((d) => d.color);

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
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm text-muted-foreground">
              Define the stages of your optical order workflow.
            </p>
            <Button size="sm" className="h-8 text-xs" onClick={() => setAddModal("statuses")}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />Add Status
            </Button>
          </div>
          {customStatuses.map((s) => <ColorPill key={s.id} item={s} />)}
        </TabsContent>

        <TabsContent value="jobTypes" className="mt-4 space-y-2">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm text-muted-foreground">
              Categorize orders by type.
            </p>
            <Button size="sm" className="h-8 text-xs" onClick={() => setAddModal("jobTypes")}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />Add Type
            </Button>
          </div>
          {customJobTypes.map((t) => <ColorPill key={t.id} item={t} />)}
        </TabsContent>

        <TabsContent value="destinations" className="mt-4 space-y-2">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm text-muted-foreground">
              Track which lab or supplier each order is sent to.
            </p>
            <Button size="sm" className="h-8 text-xs" onClick={() => setAddModal("destinations")}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />Add Destination
            </Button>
          </div>
          {customOrderDestinations.map((d) => <ColorPill key={d.id} item={d} />)}
        </TabsContent>

        <TabsContent value="columns" className="mt-4 space-y-2">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm text-muted-foreground">
              Add custom columns to track additional info.
            </p>
            <Button size="sm" className="h-8 text-xs" onClick={() => setAddColumnOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />Add Column
            </Button>
          </div>
          {customColumns.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No custom columns configured.</p>
          ) : (
            customColumns.map((c) => <ColumnItem key={c.id} col={c} />)
          )}
        </TabsContent>
      </Tabs>

      {/* Add item modal */}
      <AddItemModal
        open={!!addModal}
        onOpenChange={(open) => { if (!open) setAddModal(null); }}
        typeLabel={addModal ? typeLabels[addModal] : "Item"}
        existingColors={existingColors}
        onAdd={handleAddItem}
      />

      {/* Add column modal */}
      <AddColumnModal
        open={addColumnOpen}
        onOpenChange={setAddColumnOpen}
        onAdd={(col) => dispatch({ type: "ADD_CUSTOM_COLUMN", column: col })}
      />
    </div>
  );
}
