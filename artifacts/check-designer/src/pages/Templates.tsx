import { useLocation } from "wouter";
import { CheckSquare, FileText, CreditCard, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CHECK_TEMPLATES, type CheckTemplate } from "@/lib/checkTypes";

const TEMPLATE_ICONS: Record<string, typeof CheckSquare> = {
  "business-3up": FileText,
  voucher: CheckSquare,
  "personal-wallet": CreditCard,
  payroll: Users,
};

const LAYOUT_LABELS: Record<CheckTemplate["layout"], string> = {
  single: "1 per page",
  "3-per-page": "3 per page",
  voucher: "Check + 2 stubs",
};

export default function Templates() {
  const [, setLocation] = useLocation();

  function handleSelectTemplate(templateId: string) {
    setLocation(`/builder?template=${templateId}`);
  }

  return (
    <div className="flex-1 p-6 max-w-4xl mx-auto w-full">
      <div className="mb-8">
        <h1 className="text-2xl font-bold" data-testid="text-templates-title">Check Templates</h1>
        <p className="text-muted-foreground mt-1">Choose a template to start designing your checks</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {CHECK_TEMPLATES.map((template) => {
          const Icon = TEMPLATE_ICONS[template.id] ?? FileText;
          return (
            <Card
              key={template.id}
              className="hover:shadow-md transition-shadow cursor-pointer group"
              data-testid={`card-template-${template.id}`}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                      <Icon className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <CardTitle className="text-base">{template.name}</CardTitle>
                    </div>
                  </div>
                  <Badge variant="secondary" className="text-xs">
                    {LAYOUT_LABELS[template.layout]}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <CardDescription>{template.description}</CardDescription>

                {/* Check mini preview */}
                <div className="rounded border bg-amber-50/50 p-3 font-mono text-[9px] text-gray-600 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="font-bold text-blue-900">YOUR NAME / COMPANY</span>
                    <span>No. 1001</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Your Street Address</span>
                  </div>
                  <div className="mt-2 flex justify-between items-end">
                    <span>PAY TO: ________________________</span>
                    <span className="border px-2 py-0.5">$ _______</span>
                  </div>
                  <div>__________________________ DOLLARS</div>
                  <div className="mt-2 border-t pt-1.5 text-[8px] tracking-widest text-gray-500">
                    ⑆123456789⑆ 0001234567⑈ 001001⑉
                  </div>
                </div>

                {template.layout === "3-per-page" && (
                  <p className="text-xs text-muted-foreground">3 checks per 8.5" × 11" page</p>
                )}
                {template.layout === "voucher" && (
                  <p className="text-xs text-muted-foreground">Check + 2 remittance stubs per page</p>
                )}

                <Button
                  className="w-full"
                  onClick={() => handleSelectTemplate(template.id)}
                  data-testid={`button-use-template-${template.id}`}
                >
                  Use This Template
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
