// Mirrors: otto-job-tracker/client/src/components/notification-rules.tsx
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, Bell, Plus } from "lucide-react";
import { getColorForBadge, getDefaultStatusColor } from "@/lib/default-colors";
import { useDemoContext } from "../demo-context";

function toTitleCase(value: string) {
  return value.replace(/_/g, " ").split(" ").map((w) => w ? w.charAt(0).toUpperCase() + w.slice(1) : "").join(" ");
}

export default function DemoNotificationRules() {
  const { notificationRules, officeSettings } = useDemoContext();
  const { customStatuses } = officeSettings;
  const { toast } = useToast();

  const getStatusLabel = (statusId: string) =>
    customStatuses.find((s) => s.id === statusId)?.label || toTitleCase(statusId);

  const handleDemoAction = () => {
    toast({ title: "Demo", description: "This feature is available in the full app." });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold mb-2">Overdue Rules</h3>
          <p className="text-sm text-muted-foreground">
            Set how long a job can stay in a status before it's considered overdue
          </p>
        </div>
        <Button onClick={handleDemoAction}>
          <Plus className="mr-2 h-4 w-4" />
          Add Rule
        </Button>
      </div>

      {notificationRules.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <div className="space-y-4">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-muted rounded-full">
                <AlertTriangle className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-semibold">No Overdue Rules</h3>
              <p className="text-muted-foreground">
                Create overdue rules to get alerts when jobs sit too long in a status.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {notificationRules.map((rule) => {
            const statusItem = customStatuses.find((s) => s.id === rule.status);
            const statusColor = statusItem?.hsl ? getColorForBadge(statusItem.hsl) : (() => { const d = getDefaultStatusColor(rule.status); return d ? getColorForBadge(d.hsl) : { background: "hsl(220 14% 96%)", text: "hsl(220 9% 46%)" }; })();

            return (
              <Card key={rule.id} className={!rule.enabled ? "opacity-60" : ""}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="flex items-center gap-2">
                          <Bell className="h-4 w-4 text-muted-foreground" />
                          <h3 className="font-semibold text-lg">
                            <Badge className="border-0 mr-2" style={{ backgroundColor: statusColor.background, color: statusColor.text }}>
                              {getStatusLabel(rule.status)}
                            </Badge>
                            Status
                          </h3>
                        </div>
                        <div className="flex items-center gap-2">
                          <Switch checked={rule.enabled} onCheckedChange={handleDemoAction} />
                          <span className="text-sm font-medium">{rule.enabled ? "Enabled" : "Disabled"}</span>
                        </div>
                      </div>
                      <div className="text-sm text-muted-foreground space-y-1">
                        <p><span className="font-medium">Max Days:</span> {rule.maxDays} days</p>
                        <p>
                          <span className="font-medium">Notify Roles:</span>{" "}
                          {Array.isArray(rule.notifyRoles)
                            ? rule.notifyRoles.map((r) => r.charAt(0).toUpperCase() + r.slice(1)).join(", ")
                            : "None"}
                        </p>
                        {rule.smsEnabled && <p><span className="font-medium">SMS:</span> Enabled</p>}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={handleDemoAction}>Edit</Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
