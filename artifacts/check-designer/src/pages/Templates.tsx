import { useLocation } from "wouter";
import { CheckSquare, FileText, CreditCard } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CHECK_TEMPLATES, type CheckTemplate } from "@/lib/checkTypes";

const TEMPLATE_ICONS: Record<string, typeof CheckSquare> = {
  "business-3up":    FileText,
  "cashier":         CheckSquare,
  "personal-standard": CreditCard,
};

const LAYOUT_LABELS: Record<CheckTemplate["layout"], string> = {
  single:      "1 per page",
  "3-per-page": "3 per page",
};

/* Distinct mini-preview markup per template */
function MiniPreview({ templateId }: { templateId: string }) {
  if (templateId === "cashier") {
    return (
      <div className="rounded border bg-amber-50/50 p-3 font-mono text-[9px] text-gray-600 space-y-1.5">
        <div className="text-center font-bold text-blue-900 text-[11px]">FIRST NATIONAL BANK</div>
        <div className="text-center text-[8px] tracking-widest text-blue-700">CASHIER'S CHECK</div>
        <div className="flex justify-end text-[8px]">No. 001001</div>
        <div className="mt-1 flex justify-between items-end">
          <span>PAY TO: ________________________</span>
          <span className="border px-2 py-0.5">$ _______</span>
        </div>
        <div>________________________________ DOLLARS</div>
        <div className="border bg-blue-50/50 px-1 py-0.5 text-[7px] text-center mt-1">
          NON-NEGOTIABLE • PAYABLE IN U.S. FUNDS ONLY
        </div>
        <div className="flex justify-end border-t pt-1 text-[8px]">
          <span className="border-b border-gray-400 min-w-[100px]">Authorized Signature</span>
        </div>
        <div className="border-t pt-1.5 text-[8px] tracking-widest text-gray-500">
          ⑆123456789⑆ 0001234567⑈ 001001⑉
        </div>
      </div>
    );
  }

  if (templateId === "business-3up") {
    return (
      <div className="rounded border bg-amber-50/50 p-3 font-mono text-[9px] text-gray-600 space-y-1.5">
        <div className="flex justify-between">
          <div>
            <div className="font-bold text-blue-900">ACME CORPORATION</div>
            <div>123 Business Ave, Suite 100</div>
          </div>
          <span>No. 1001</span>
        </div>
        <div className="mt-1 flex justify-between items-end">
          <span>PAY TO: ________________________</span>
          <span className="border px-2 py-0.5">$ _______</span>
        </div>
        <div>__________________________ DOLLARS</div>
        <div className="flex justify-between mt-1 text-[8px]">
          <span>MEMO: ____________</span>
          <span>Signature: ____________</span>
        </div>
        <div className="border-t pt-1.5 text-[8px] tracking-widest text-gray-500">
          ⑆123456789⑆ 0001234567⑈ 001001⑉
        </div>
      </div>
    );
  }

  /* personal-standard */
  return (
    <div className="rounded border bg-amber-50/50 p-3 font-mono text-[9px] text-gray-600 space-y-1.5">
      <div className="flex justify-between">
        <div>
          <div className="font-bold text-blue-900">PERSONAL CHECK</div>
          <div className="text-[8px]">123 Main Street</div>
        </div>
        <span>No. 000123</span>
      </div>
      <div className="mt-1 flex justify-between items-end">
        <span>PAY TO: ________________________</span>
        <span className="border px-2 py-0.5">$ _______</span>
      </div>
      <div>________________________________ DOLLARS</div>
      <div className="mt-1 flex justify-between text-[8px]">
        <span>MEMO: ____________</span>
        <span>Signature: ____________</span>
      </div>
      <div className="border-t pt-1.5 text-[8px] tracking-widest text-gray-500">
        ⑆123456789⑆ 0001234567⑈ 001001⑉
      </div>
    </div>
  );
}

export default function Templates() {
  const [, setLocation] = useLocation();

  function handleSelectTemplate(templateId: string) {
    // Route each template to its own dedicated builder page
    switch (templateId) {
      case "personal-standard":
        setLocation("/builder/personal");
        break;
      case "business-3up":
        setLocation("/builder/business");
        break;
      case "cashier":
        setLocation("/builder/cashier");
        break;
      default:
        // fallback – shouldn't happen but keeps TS happy
        setLocation(`/builder?template=${templateId}`);
    }
  }

  return (
    <div className="flex-1 p-6 max-w-4xl mx-auto w-full">
      <div className="mb-8">
        <h1 className="text-2xl font-bold" data-testid="text-templates-title">Check Templates</h1>
        <p className="text-muted-foreground mt-1">Choose a template to start designing your checks</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {CHECK_TEMPLATES.map((template) => {
          const Icon = TEMPLATE_ICONS[template.id] ?? FileText;
          return (
            <Card
              key={template.id}
              className="hover:shadow-md transition-shadow flex flex-col"
              data-testid={`card-template-${template.id}`}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-primary" />
                    </div>
                    <CardTitle className="text-base leading-tight">{template.name}</CardTitle>
                  </div>
                  <Badge variant="secondary" className="text-xs shrink-0 ml-2">
                    {LAYOUT_LABELS[template.layout]}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-4 flex-1">
                <CardDescription className="text-xs">{template.description}</CardDescription>
                <MiniPreview templateId={template.id} />
                <Button
                  className="w-full mt-auto"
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