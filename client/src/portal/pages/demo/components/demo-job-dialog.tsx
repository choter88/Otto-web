// Mirrors: otto-job-tracker/client/src/components/job-dialog.tsx
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Save, User, Briefcase } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDemoContext } from "../demo-context";
import type { DemoJob } from "../demo-types";

/** Format phone as (XXX) XXX-XXXX while typing */
function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

/** Generate a sequential order ID */
let orderSeq = 2000;
function nextOrderId(): string {
  return `OD-${++orderSeq}`;
}

interface DemoJobDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editJob?: DemoJob; // undefined = create mode
}

export default function DemoJobDialog({ open, onOpenChange, editJob }: DemoJobDialogProps) {
  const { officeSettings, currentUser, dispatch } = useDemoContext();
  const { customStatuses, customJobTypes, customOrderDestinations, customColumns } = officeSettings;

  const isEdit = !!editJob;

  // Form state
  const [firstName, setFirstName] = useState(editJob?.patientFirstName ?? "");
  const [lastName, setLastName] = useState(editJob?.patientLastName ?? "");
  const [phone, setPhone] = useState(editJob?.phone ?? "");
  const [jobType, setJobType] = useState(editJob?.jobType ?? "");
  const [status, setStatus] = useState(editJob?.status ?? "job_created");
  const [destination, setDestination] = useState(editJob?.orderDestination ?? "");
  const [notes, setNotes] = useState(editJob?.notes ?? "");
  const [isRedo, setIsRedo] = useState(editJob?.isRedoJob ?? false);
  const [customValues, setCustomValues] = useState<Record<string, any>>(editJob?.customColumnValues ?? {});

  // Validation
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!firstName.trim() && !lastName.trim()) errs.name = "Patient name is required";
    if (!jobType) errs.jobType = "Please select a job type";
    if (!status) errs.status = "Please select a status";
    if (!destination) errs.destination = "Order destination is required";
    if (phone && phone.replace(/\D/g, "").length < 10 && phone.replace(/\D/g, "").length > 0) {
      errs.phone = "Phone must be at least 10 digits";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    if (isEdit && editJob) {
      // Update existing job via status change + custom column updates
      if (editJob.status !== status) {
        dispatch({ type: "UPDATE_JOB_STATUS", jobId: editJob.id, newStatus: status });
      }
      // Custom columns
      for (const [key, val] of Object.entries(customValues)) {
        if (editJob.customColumnValues?.[key] !== val) {
          dispatch({ type: "UPDATE_CUSTOM_COLUMN", jobId: editJob.id, columnId: key, value: val });
        }
      }
      onOpenChange(false);
      return;
    }

    // Create new job
    const now = Date.now();
    const newJob: DemoJob = {
      id: `job-new-${now}`,
      orderId: nextOrderId(),
      patientFirstName: firstName.trim(),
      patientLastName: lastName.trim(),
      trayNumber: null,
      phone: phone || null,
      jobType,
      status,
      orderDestination: destination,
      officeId: "office-demo",
      createdBy: currentUser.id,
      statusChangedAt: now,
      customColumnValues: customValues,
      isRedoJob: isRedo,
      originalJobId: null,
      notes: notes.trim() || null,
      createdAt: now,
      updatedAt: now,
    };

    dispatch({ type: "CREATE_JOB", job: newJob });
    onOpenChange(false);

    // Reset form
    setFirstName("");
    setLastName("");
    setPhone("");
    setJobType("");
    setStatus("job_created");
    setDestination("");
    setNotes("");
    setIsRedo(false);
    setCustomValues({});
    setErrors({});
  };

  const handleClose = () => {
    onOpenChange(false);
    setErrors({});
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Job" : "Create New Job"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Patient Information */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-3">
              <User className="h-4 w-4 text-muted-foreground" />
              <h3 className="font-semibold text-lg">Patient Information</h3>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="firstName">First Name *</Label>
                <Input
                  id="firstName"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Jane"
                  className={cn(errors.name && "border-destructive")}
                />
              </div>
              <div>
                <Label htmlFor="lastName">Last Name *</Label>
                <Input
                  id="lastName"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Doe"
                  className={cn(errors.name && "border-destructive")}
                />
                {errors.name && <p className="text-sm text-destructive mt-1">{errors.name}</p>}
              </div>
            </div>
            <div>
              <Label htmlFor="phone">Phone Number</Label>
              <Input
                id="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(formatPhone(e.target.value))}
                placeholder="(555) 123-4567"
                className={cn(errors.phone && "border-destructive")}
              />
              {errors.phone && <p className="text-sm text-destructive mt-1">{errors.phone}</p>}
            </div>
          </div>

          {/* Job Details */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-3">
              <Briefcase className="h-4 w-4 text-muted-foreground" />
              <h3 className="font-semibold text-lg">Job Details</h3>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Job Type *</Label>
                <Select value={jobType} onValueChange={setJobType}>
                  <SelectTrigger className={cn(errors.jobType && "border-destructive")}>
                    <SelectValue placeholder="Select type..." />
                  </SelectTrigger>
                  <SelectContent>
                    {customJobTypes.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.jobType && <p className="text-sm text-destructive mt-1">{errors.jobType}</p>}
              </div>
              <div>
                <Label>Status *</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger className={cn(errors.status && "border-destructive")}>
                    <SelectValue placeholder="Select status..." />
                  </SelectTrigger>
                  <SelectContent>
                    {customStatuses.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.status && <p className="text-sm text-destructive mt-1">{errors.status}</p>}
              </div>
              <div>
                <Label>Order Destination *</Label>
                <Select value={destination} onValueChange={setDestination}>
                  <SelectTrigger className={cn(errors.destination && "border-destructive")}>
                    <SelectValue placeholder="Select destination..." />
                  </SelectTrigger>
                  <SelectContent>
                    {customOrderDestinations.map((d) => (
                      <SelectItem key={d.id} value={d.id}>{d.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.destination && <p className="text-sm text-destructive mt-1">{errors.destination}</p>}
              </div>
              <div>
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional notes..."
                  rows={2}
                />
              </div>
            </div>
          </div>

          {/* Redo Order */}
          <div className="p-4 bg-muted rounded-lg space-y-4">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="isRedo"
                checked={isRedo}
                onCheckedChange={(checked) => setIsRedo(!!checked)}
              />
              <div>
                <Label htmlFor="isRedo" className="text-sm font-medium cursor-pointer">Redo Order?</Label>
                <p className="text-xs text-muted-foreground">Create a new job linked to an original order</p>
              </div>
            </div>
          </div>

          {/* Custom Fields */}
          {customColumns.filter((c) => c.active).length > 0 && (
            <div className="space-y-4">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Custom Fields</h3>
              <div className="grid grid-cols-2 gap-4">
                {customColumns.filter((c) => c.active).map((col) => (
                  <div key={col.id}>
                    <Label>{col.name}</Label>
                    {col.type === "select" && col.options ? (
                      <Select
                        value={customValues[col.id] ?? "__none__"}
                        onValueChange={(v) => setCustomValues((prev) => ({ ...prev, [col.id]: v === "__none__" ? null : v }))}
                      >
                        <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">(none)</SelectItem>
                          {col.options.map((opt) => (
                            <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : col.type === "number" ? (
                      <Input
                        type="number"
                        value={customValues[col.id] ?? ""}
                        onChange={(e) => setCustomValues((prev) => ({ ...prev, [col.id]: e.target.value ? Number(e.target.value) : null }))}
                      />
                    ) : col.type === "date" ? (
                      <Input
                        type="date"
                        value={customValues[col.id] ?? ""}
                        onChange={(e) => setCustomValues((prev) => ({ ...prev, [col.id]: e.target.value || null }))}
                      />
                    ) : (
                      <Input
                        type="text"
                        value={customValues[col.id] ?? ""}
                        onChange={(e) => setCustomValues((prev) => ({ ...prev, [col.id]: e.target.value || null }))}
                        placeholder={`Enter ${col.name.toLowerCase()}...`}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3 pt-4 border-t border-border">
            <Button type="submit" className="flex-1">
              <Save className="h-4 w-4 mr-2" />
              {isEdit ? "Update Job" : "Create Job"}
            </Button>
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
