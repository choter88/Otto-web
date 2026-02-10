import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { 
  Settings, 
  ListTodo, 
  Tag, 
  Bell, 
  MessageSquare, 
  Building, 
  Save,
  Plus,
  Trash2,
  GripVertical,
  Columns,
  Download,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import NotificationRules from "./notification-rules";
import { DEFAULT_STATUS_COLORS, DEFAULT_JOB_TYPE_COLORS, hexToHSL, getNextAvailableColor } from "@/lib/default-colors";
import type { Office } from "@shared/schema";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface SettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface SortableItemProps {
  id: string;
  item: any;
  type: 'statuses' | 'jobTypes' | 'destinations';
  isDraggable: boolean;
  updateCustomItem: (type: 'statuses' | 'jobTypes' | 'destinations', id: string, updates: any) => void;
  deleteCustomItem: (type: 'statuses' | 'jobTypes' | 'destinations', id: string) => void;
}

function SortableItem({ id, item, type, isDraggable, updateCustomItem, deleteCustomItem }: SortableItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ 
    id: id,
    disabled: !isDraggable,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 p-4 bg-card border border-border rounded-lg hover:shadow-soft transition-shadow ${
        isDragging ? 'shadow-lg z-50' : ''
      }`}
      data-testid={`custom-item-${item.id}`}
    >
      {isDraggable ? (
        <div {...attributes} {...listeners} className="cursor-move">
          <GripVertical className="h-4 w-4 text-muted-foreground" />
        </div>
      ) : (
        <div className="cursor-not-allowed opacity-50">
          <GripVertical className="h-4 w-4 text-muted-foreground" />
        </div>
      )}
      
      <div className="flex-1">
        <Input
          value={item.label}
          onChange={(e) => updateCustomItem(type, item.id, { label: e.target.value })}
          className="font-medium"
          data-testid={`input-label-${item.id}`}
        />
      </div>

      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Color:</span>
        <Input
          type="color"
          value={item.color}
          onChange={(e) => updateCustomItem(type, item.id, { color: e.target.value })}
          className="w-10 h-10 rounded cursor-pointer border border-border"
          data-testid={`input-color-${item.id}`}
        />
      </div>

      <Button
        variant="ghost"
        size="icon"
        onClick={() => deleteCustomItem(type, item.id)}
        disabled={item.id === 'job_created' || item.id === 'completed'}
        data-testid={`button-delete-${item.id}`}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}

export default function SettingsModal({ open, onOpenChange }: SettingsModalProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("general");
  const [showExportWarning, setShowExportWarning] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const { data: office, isLoading } = useQuery<Office>({
    queryKey: ["/api/offices", user?.officeId],
    enabled: !!user?.officeId && open,
  });

  const updateOfficeMutation = useMutation({
    mutationFn: async (settings: any) => {
      const res = await apiRequest("PUT", `/api/offices/${user?.officeId}`, {
        settings,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/offices", user?.officeId] });
      toast({
        title: "Success",
        description: "Settings saved successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const [customStatuses, setCustomStatuses] = useState<any[]>([]);
  const [customJobTypes, setCustomJobTypes] = useState<any[]>([]);
  const [customOrderDestinations, setCustomOrderDestinations] = useState<any[]>([]);
  const [customColumns, setCustomColumns] = useState<any[]>([]);
  const [smsSettings, setSmsSettings] = useState<any>({});
  const [jobIdentifierMode, setJobIdentifierMode] = useState<"patientName" | "trayNumber">("patientName");
  const [activeId, setActiveId] = useState<string | null>(null);

  // Drag and drop sensors
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Initialize state when office data loads
  useEffect(() => {
    if (office?.settings) {
      const settings = office.settings as any;
      // Initialize with defaults if no custom settings exist
      const existingStatuses = settings.customStatuses || [];
      const existingTypes = settings.customJobTypes || [];
      
      // Merge existing settings with defaults (existing settings take priority)
      const mergedStatuses = existingStatuses.length > 0 
        ? existingStatuses 
        : DEFAULT_STATUS_COLORS.map(def => ({ 
            id: def.id, 
            label: def.label, 
            color: def.hex,
            hsl: def.hsl,
            order: def.order 
          }));
      
      const mergedTypes = existingTypes.length > 0 
        ? existingTypes 
        : DEFAULT_JOB_TYPE_COLORS.map(def => ({ 
            id: def.id, 
            label: def.label, 
            color: def.hex,
            hsl: def.hsl,
            order: def.order 
          }));
      
      setCustomStatuses(mergedStatuses);
      setCustomJobTypes(mergedTypes);
      setCustomOrderDestinations(settings.customOrderDestinations || []);
      setCustomColumns(settings.customColumns || []);
      setSmsSettings({
        smsEnabled: settings.smsEnabled || false,
        smsTemplates: settings.smsTemplates || {},
      });
      setJobIdentifierMode(settings.jobIdentifierMode || "patientName");
    }
  }, [office]);

  const handleSaveSettings = () => {
    const updatedSettings = {
      ...(office?.settings || {}),
      customStatuses,
      customJobTypes,
      customOrderDestinations,
      customColumns,
      jobIdentifierMode,
      ...smsSettings,
    };

    updateOfficeMutation.mutate(updatedSettings);
  };

  const addCustomItem = (type: 'statuses' | 'jobTypes' | 'destinations') => {
    const existingItems = type === 'statuses' ? customStatuses
      : type === 'jobTypes' ? customJobTypes
      : customOrderDestinations;
    const usedColors = existingItems.map((item: any) => item.color || item.hex || '').filter(Boolean);
    const nextColor = getNextAvailableColor(usedColors);
    const newItem = {
      id: `custom_${Date.now()}`,
      label: `New ${type === 'statuses' ? 'Status' : type === 'jobTypes' ? 'Type' : 'Destination'}`,
      color: nextColor.hex,
      hsl: nextColor.hsl,
      order: 999,
    };

    if (type === 'statuses') {
      setCustomStatuses([...customStatuses, newItem]);
    } else if (type === 'jobTypes') {
      setCustomJobTypes([...customJobTypes, newItem]);
    } else {
      setCustomOrderDestinations([...customOrderDestinations, newItem]);
    }
  };

  const updateCustomItem = (type: 'statuses' | 'jobTypes' | 'destinations', id: string, updates: any) => {
    // If color is being updated, also calculate and store HSL
    if (updates.color && updates.color.startsWith('#')) {
      updates.hsl = hexToHSL(updates.color);
    }
    
    if (type === 'statuses') {
      setCustomStatuses(customStatuses.map(item => 
        item.id === id ? { ...item, ...updates } : item
      ));
    } else if (type === 'jobTypes') {
      setCustomJobTypes(customJobTypes.map(item => 
        item.id === id ? { ...item, ...updates } : item
      ));
    } else {
      setCustomOrderDestinations(customOrderDestinations.map(item => 
        item.id === id ? { ...item, ...updates } : item
      ));
    }
  };

  const deleteCustomItem = (type: 'statuses' | 'jobTypes' | 'destinations', id: string) => {
    if (type === 'statuses') {
      // Don't allow deleting required statuses
      if (id === 'job_created' || id === 'completed') return;
      setCustomStatuses(customStatuses.filter(item => item.id !== id));
    } else if (type === 'jobTypes') {
      setCustomJobTypes(customJobTypes.filter(item => item.id !== id));
    } else {
      setCustomOrderDestinations(customOrderDestinations.filter(item => item.id !== id));
    }
  };

  const addCustomColumn = () => {
    const newColumn = {
      id: `col_${Date.now()}`,
      name: 'New Column',
      type: 'text',
      order: customColumns.length,
      active: true,
    };
    setCustomColumns([...customColumns, newColumn]);
  };

  const updateCustomColumn = (id: string, updates: any) => {
    setCustomColumns(customColumns.map(col => 
      col.id === id ? { ...col, ...updates } : col
    ));
  };

  const deleteCustomColumn = (id: string) => {
    setCustomColumns(customColumns.filter(col => col.id !== id));
  };

  // Drag and drop handlers
  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent, type: 'statuses' | 'jobTypes' | 'destinations') => {
    const { active, over } = event;
    
    setActiveId(null);

    if (!over || active.id === over.id) {
      return;
    }

    if (type === 'statuses') {
      const oldIndex = customStatuses.findIndex(item => item.id === active.id);
      const newIndex = customStatuses.findIndex(item => item.id === over.id);

      // Prevent moving job_created or completed
      if (customStatuses[oldIndex].id === 'job_created' || customStatuses[oldIndex].id === 'completed') {
        return;
      }

      // Prevent dropping on position 0 (job_created) or last position (completed)
      if (newIndex === 0 || newIndex === customStatuses.length - 1) {
        return;
      }

      const reorderedStatuses = arrayMove(customStatuses, oldIndex, newIndex);
      
      // Post-move validation: Ensure job_created is still first and completed is still last
      const jobCreatedIndex = reorderedStatuses.findIndex(s => s.id === 'job_created');
      const completedIndex = reorderedStatuses.findIndex(s => s.id === 'completed');

      if (jobCreatedIndex !== 0 || completedIndex !== reorderedStatuses.length - 1) {
        // Invalid move - don't apply
        return;
      }

      setCustomStatuses(reorderedStatuses);
    } else if (type === 'jobTypes') {
      const oldIndex = customJobTypes.findIndex(item => item.id === active.id);
      const newIndex = customJobTypes.findIndex(item => item.id === over.id);
      const reorderedTypes = arrayMove(customJobTypes, oldIndex, newIndex);
      setCustomJobTypes(reorderedTypes);
    } else if (type === 'destinations') {
      const oldIndex = customOrderDestinations.findIndex(item => item.id === active.id);
      const newIndex = customOrderDestinations.findIndex(item => item.id === over.id);
      const reorderedDestinations = arrayMove(customOrderDestinations, oldIndex, newIndex);
      setCustomOrderDestinations(reorderedDestinations);
    }
  };

  const renderCustomItemList = (
    items: any[], 
    type: 'statuses' | 'jobTypes' | 'destinations',
    title: string,
    description: string
  ) => {
    const itemIds = items.map(item => item.id);

    return (
      <div className="space-y-4">
        <div className="mb-6">
          <h3 className="text-lg font-semibold mb-2">{title}</h3>
          <p className="text-sm text-muted-foreground mb-4">{description}</p>
          <Button
            onClick={() => addCustomItem(type)}
            data-testid={`button-add-${type}`}
          >
            <Plus className="mr-2 h-4 w-4" />
            Add {type === 'statuses' ? 'Status' : type === 'jobTypes' ? 'Type' : 'Destination'}
          </Button>
        </div>

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={(event) => handleDragEnd(event, type)}
        >
          <SortableContext items={itemIds} strategy={verticalListSortingStrategy}>
            <div className="space-y-3">
              {items.map((item) => {
                // For statuses, only middle items are draggable
                const isDraggable = type === 'statuses' 
                  ? item.id !== 'job_created' && item.id !== 'completed'
                  : true;

                return (
                  <SortableItem
                    key={item.id}
                    id={item.id}
                    item={item}
                    type={type}
                    isDraggable={isDraggable}
                    updateCustomItem={updateCustomItem}
                    deleteCustomItem={deleteCustomItem}
                  />
                );
              })}
            </div>
          </SortableContext>
        </DndContext>

        {type === 'statuses' && (
          <div className="p-4 bg-muted rounded-lg">
            <p className="text-sm text-muted-foreground">
              <span className="inline-block w-2 h-2 bg-info rounded-full mr-2"></span>
              "Job Created" and "Completed" statuses cannot be moved or deleted as they are required for workflow.
            </p>
          </div>
        )}
      </div>
    );
  };

  if (!open || isLoading) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-full max-w-5xl h-[85vh] overflow-hidden flex flex-col animate-fade-in p-0">
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle className="flex items-center gap-2 text-2xl">
            <Settings className="h-6 w-6" />
            Office Settings
          </DialogTitle>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex overflow-hidden">
          <TabsList className="flex flex-col items-stretch justify-start bg-muted/50 border-r border-border h-full w-48 min-w-[12rem] rounded-none p-2 gap-1 overflow-y-auto shrink-0">
            <TabsTrigger 
              value="general" 
              className="justify-start rounded-md border-0 px-3 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm text-sm"
              data-testid="tab-general"
            >
              <Settings className="mr-2 h-4 w-4 shrink-0" />
              General
            </TabsTrigger>
            <TabsTrigger 
              value="statuses" 
              className="justify-start rounded-md border-0 px-3 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm text-sm"
              data-testid="tab-statuses"
            >
              <ListTodo className="mr-2 h-4 w-4 shrink-0" />
              Statuses
            </TabsTrigger>
            <TabsTrigger 
              value="types"
              className="justify-start rounded-md border-0 px-3 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm text-sm"
              data-testid="tab-types"
            >
              <Tag className="mr-2 h-4 w-4 shrink-0" />
              Job Types
            </TabsTrigger>
            <TabsTrigger 
              value="destinations"
              className="justify-start rounded-md border-0 px-3 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm text-sm"
              data-testid="tab-destinations"
            >
              <Building className="mr-2 h-4 w-4 shrink-0" />
              Destinations
            </TabsTrigger>
            <TabsTrigger 
              value="customColumns"
              className="justify-start rounded-md border-0 px-3 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm text-sm"
              data-testid="tab-custom-columns"
            >
              <Columns className="mr-2 h-4 w-4 shrink-0" />
              Columns
            </TabsTrigger>
            <TabsTrigger 
              value="notifications"
              className="justify-start rounded-md border-0 px-3 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm text-sm"
              data-testid="tab-notifications"
            >
              <Bell className="mr-2 h-4 w-4 shrink-0" />
              Notifications
            </TabsTrigger>
            <TabsTrigger 
              value="sms"
              className="justify-start rounded-md border-0 px-3 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm text-sm"
              data-testid="tab-sms"
            >
              <MessageSquare className="mr-2 h-4 w-4 shrink-0" />
              SMS
            </TabsTrigger>
            {(user?.role === "owner" || user?.role === "manager") && (
              <TabsTrigger 
                value="export"
                className="justify-start rounded-md border-0 px-3 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm text-sm"
                data-testid="tab-export"
              >
                <Download className="mr-2 h-4 w-4 shrink-0" />
                Export
              </TabsTrigger>
            )}
          </TabsList>

          <div className="flex-1 overflow-y-auto flex flex-col">
            <TabsContent value="general" className="p-6 mt-0">
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold mb-2">General Settings</h3>
                  <p className="text-sm text-muted-foreground mb-6">
                    Configure how jobs are identified and displayed in your practice.
                  </p>
                </div>

                <div className="bg-card border border-border rounded-lg p-6">
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <Label className="text-base font-medium">Job Identifier Mode</Label>
                      <p className="text-sm text-muted-foreground">
                        Choose how jobs are identified in your practice.
                      </p>
                    </div>
                    <Select 
                      value={jobIdentifierMode} 
                      onValueChange={(value: "patientName" | "trayNumber") => setJobIdentifierMode(value)}
                    >
                      <SelectTrigger className="w-full max-w-xs" data-testid="select-identifier-mode">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="patientName">Patient Name</SelectItem>
                        <SelectItem value="trayNumber">Tray Number</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="mt-4 p-4 bg-muted rounded-lg">
                    <p className="text-sm text-muted-foreground">
                      {jobIdentifierMode === "patientName" 
                        ? "Jobs will be identified by patient first initial and last name (e.g., \"J. Smith\")."
                        : "Jobs will be identified by a manually-entered tray number. Patient name fields will not be required."}
                    </p>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="statuses" className="p-6 mt-0">
              {renderCustomItemList(
                customStatuses,
                'statuses',
                'Custom Job Statuses',
                'Customize the workflow stages for your jobs. Drag to reorder.'
              )}
            </TabsContent>

            <TabsContent value="types" className="p-6 mt-0">
              {renderCustomItemList(
                customJobTypes,
                'jobTypes',
                'Custom Job Types',
                'Define the types of jobs your practice handles.'
              )}
            </TabsContent>

            <TabsContent value="destinations" className="p-6 mt-0">
              {renderCustomItemList(
                customOrderDestinations,
                'destinations',
                'Order Destinations',
                'Manage the labs and vendors you work with.'
              )}
            </TabsContent>

            <TabsContent value="customColumns" className="p-6 mt-0">
              <div className="space-y-4">
                <div className="mb-6">
                  <h3 className="text-lg font-semibold mb-2">Custom Columns</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Create custom columns to track additional information for your jobs.
                  </p>
                  <Button
                    onClick={addCustomColumn}
                    data-testid="button-add-custom-column"
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Add Column
                  </Button>
                </div>

                <div className="space-y-3">
                  {customColumns.map((column) => (
                    <div
                      key={column.id}
                      className="flex items-center gap-3 p-4 bg-card border border-border rounded-lg hover:shadow-soft transition-shadow"
                      data-testid={`custom-column-${column.id}`}
                    >
                      <GripVertical className="h-4 w-4 text-muted-foreground cursor-move" />
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap gap-3 items-end">
                          <div className="flex-1 min-w-[120px]">
                            <Label htmlFor={`column-name-${column.id}`} className="text-xs text-muted-foreground mb-1">
                              Name
                            </Label>
                            <Input
                              id={`column-name-${column.id}`}
                              value={column.name}
                              onChange={(e) => updateCustomColumn(column.id, { name: e.target.value })}
                              className="font-medium"
                              data-testid={`input-column-name-${column.id}`}
                            />
                          </div>

                          <div className="w-28">
                            <Label htmlFor={`column-type-${column.id}`} className="text-xs text-muted-foreground mb-1">
                              Type
                            </Label>
                            <Select
                              value={column.type}
                              onValueChange={(value) => updateCustomColumn(column.id, { type: value })}
                            >
                              <SelectTrigger 
                                id={`column-type-${column.id}`}
                                data-testid={`select-column-type-${column.id}`}
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="text">Text</SelectItem>
                                <SelectItem value="checkbox">Checkbox</SelectItem>
                                <SelectItem value="date">Date</SelectItem>
                                <SelectItem value="number">Number</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="flex items-center gap-2">
                            <Label htmlFor={`column-active-${column.id}`} className="text-xs text-muted-foreground">
                              Active
                            </Label>
                            <Switch
                              id={`column-active-${column.id}`}
                              checked={column.active}
                              onCheckedChange={(checked) => updateCustomColumn(column.id, { active: checked })}
                              data-testid={`switch-column-active-${column.id}`}
                            />
                          </div>
                        </div>
                      </div>

                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteCustomColumn(column.id)}
                        data-testid={`button-delete-column-${column.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>

                {customColumns.length === 0 && (
                  <div className="p-8 text-center bg-muted rounded-lg">
                    <p className="text-sm text-muted-foreground">
                      No custom columns yet. Click "Add Column" to create your first custom column.
                    </p>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="notifications" className="p-6 mt-0">
              <NotificationRules />
            </TabsContent>

            <TabsContent value="sms" className="p-6 mt-0">
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold mb-4">SMS Configuration</h3>
                  
                  <div className="space-y-4">
                    <div className="flex items-start gap-4">
                      <div className="flex-1">
                        <Label htmlFor="sms-enabled" className="text-base font-medium">
                          Enable SMS Notifications
                        </Label>
                        <p className="text-sm text-muted-foreground">
                          Allow the system to send SMS updates to patients
                        </p>
                      </div>
                      <Switch
                        id="sms-enabled"
                        checked={smsSettings.smsEnabled}
                        onCheckedChange={(checked) => setSmsSettings({
                          ...smsSettings,
                          smsEnabled: checked
                        })}
                        data-testid="switch-sms-enabled"
                        className="shrink-0 mt-1"
                      />
                    </div>

                    {smsSettings.smsEnabled && (
                      <div className="space-y-4 pt-4 border-t border-border">
                        <div>
                          <Label htmlFor="ordered-template">Order Placed Template</Label>
                          <Textarea
                            id="ordered-template"
                            value={smsSettings.smsTemplates?.ordered || ''}
                            onChange={(e) => setSmsSettings({
                              ...smsSettings,
                              smsTemplates: {
                                ...smsSettings.smsTemplates,
                                ordered: e.target.value
                              }
                            })}
                            placeholder="Your {job_type} order has been placed..."
                            rows={3}
                            data-testid="textarea-ordered-template"
                          />
                        </div>

                        <div>
                          <Label htmlFor="progress-template">In Progress Template</Label>
                          <Textarea
                            id="progress-template"
                            value={smsSettings.smsTemplates?.in_progress || ''}
                            onChange={(e) => setSmsSettings({
                              ...smsSettings,
                              smsTemplates: {
                                ...smsSettings.smsTemplates,
                                in_progress: e.target.value
                              }
                            })}
                            placeholder="Your {job_type} order is now in progress..."
                            rows={3}
                            data-testid="textarea-progress-template"
                          />
                        </div>

                        <div>
                          <Label htmlFor="ready-template">Ready for Pickup Template</Label>
                          <Textarea
                            id="ready-template"
                            value={smsSettings.smsTemplates?.ready_for_pickup || ''}
                            onChange={(e) => setSmsSettings({
                              ...smsSettings,
                              smsTemplates: {
                                ...smsSettings.smsTemplates,
                                ready_for_pickup: e.target.value
                              }
                            })}
                            placeholder="Great news! Your {job_type} order is ready..."
                            rows={3}
                            data-testid="textarea-ready-template"
                          />
                        </div>

                        <div className="p-4 bg-muted rounded-lg">
                          <h4 className="font-medium mb-2">Available Variables:</h4>
                          <div className="text-sm text-muted-foreground space-y-1">
                            <p><code>{"{job_type}"}</code> - Type of job (contacts, glasses, etc.)</p>
                            <p><code>{"{status}"}</code> - Current job status</p>
                            <p><code>{"{office_name}"}</code> - Your practice name</p>
                            <p><code>{"{office_phone}"}</code> - Your practice phone number</p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </TabsContent>

            {(user?.role === "owner" || user?.role === "manager") && (
              <TabsContent value="export" className="p-6 mt-0">
                <div className="space-y-6">
                  <div>
                    <h3 className="text-lg font-semibold mb-2">Export Data</h3>
                    <p className="text-sm text-muted-foreground mb-6">
                      Download a snapshot of your office data that can be imported into the Otto Tracker desktop app.
                    </p>
                  </div>

                  <div className="bg-card border border-border rounded-lg p-6 space-y-4">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="h-5 w-5 text-amber-500 mt-0.5 flex-shrink-0" />
                      <div className="space-y-2">
                        <p className="text-sm font-medium">What's included in the export:</p>
                        <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                          <li>All active jobs and past (archived) jobs</li>
                          <li>Job comments and status history for active jobs</li>
                          <li>Office settings, custom statuses, job types, and destinations</li>
                          <li>Notification rules</li>
                        </ul>
                        <p className="text-sm text-muted-foreground mt-3">
                          User accounts are exported as read-only identities for attribution purposes only. 
                          No real email addresses or passwords are included.
                        </p>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-border">
                      <Button
                        onClick={() => setShowExportWarning(true)}
                        disabled={isExporting}
                        data-testid="button-export-data"
                      >
                        {isExporting ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Preparing Export...
                          </>
                        ) : (
                          <>
                            <Download className="mr-2 h-4 w-4" />
                            Export Snapshot
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              </TabsContent>
            )}

            <div className="flex gap-3 p-6 pt-4 border-t border-border mt-auto">
              <Button
                onClick={handleSaveSettings}
                className="flex-1"
                disabled={updateOfficeMutation.isPending}
                data-testid="button-save-settings"
              >
                {updateOfficeMutation.isPending ? (
                  <>
                    <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-background border-t-primary" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Save Changes
                  </>
                )}
              </Button>
              <Button variant="outline" onClick={() => onOpenChange(false)} data-testid="button-cancel-settings">
                Cancel
              </Button>
            </div>
          </div>
        </Tabs>

        <AlertDialog open={showExportWarning} onOpenChange={setShowExportWarning}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-500" />
                Export Data Warning
              </AlertDialogTitle>
              <AlertDialogDescription className="space-y-2">
                <span className="block">
                  This file contains patient and job data. Please handle it securely:
                </span>
                <span className="block">
                  - Store it in a safe location
                </span>
                <span className="block">
                  - Delete the file after importing into the desktop app
                </span>
                <span className="block">
                  - Do not share it via email or messaging
                </span>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-export-cancel">Cancel</AlertDialogCancel>
              <AlertDialogAction
                data-testid="button-export-confirm"
                onClick={() => {
                  setIsExporting(true);
                  const link = document.createElement("a");
                  link.href = "/api/migration/export-snapshot";
                  link.download = "";
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                  setTimeout(() => {
                    setIsExporting(false);
                    toast({
                      title: "Export started",
                      description: "Your snapshot file is being downloaded.",
                    });
                  }, 2000);
                }}
              >
                <Download className="mr-2 h-4 w-4" />
                Download Export
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

      </DialogContent>
    </Dialog>
  );
}
