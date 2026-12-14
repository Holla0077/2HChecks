import { CHECK_BACKGROUNDS, DEFAULT_BACKGROUND, type CheckBackground } from "@/lib/checkBackgrounds";
import { useState } from "react";
import { useLocation } from "wouter";
import { ArrowRight, Building2, Landmark, Wallet } from "lucide-react";
import { LayoutArtwork } from "@/components/LayoutArtwork";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { defaultCheckLayout, layoutItemsForTemplate } from "@/lib/checkLayout";
import { DEFAULT_TEMPLATE_BANK, TEMPLATE_BANKS, TEMPLATE_CATEGORIES, templatesForBank, type TemplateBank } from "@/lib/templateRegistry";
import type { CheckType } from "@/lib/checkTypes";

const icons = { personal: Wallet, business: Building2, cashier: Landmark };

export default function Templates() {
  const [, navigate] = useLocation();
  const [bankSelection, setBankSelection] = useState<Partial<Record<CheckType, TemplateBank>>>({});

  const [backgrounds, setBackgrounds] = useState<Partial<Record<CheckType, CheckBackground>>>({});

  function selectBank(type: CheckType, bank: TemplateBank) {
    setBankSelection(current => ({ ...current, [type]: bank }));
  }
  return <div className="workspace-page">
    <header className="workspace-page-header">
      <h1 data-testid="text-templates-title">Check Templates</h1>
      <p>Choose a design for your next check.</p>
    </header>
    <div className="space-y-6">
      {(Object.entries(TEMPLATE_CATEGORIES) as [CheckType, (typeof TEMPLATE_CATEGORIES)[CheckType]][]).map(([type, category]) => {
        const Icon = icons[type];
        const bank = type === "business" ? DEFAULT_TEMPLATE_BANK : bankSelection[type] ?? DEFAULT_TEMPLATE_BANK;
        const templates = templatesForBank(type, bank);
        const background = backgrounds[type] ?? DEFAULT_BACKGROUND;
        const generic = bank === DEFAULT_TEMPLATE_BANK;
        return <section key={type} aria-labelledby={`template-category-${type}`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id={`template-category-${type}`} className="flex items-center gap-2 text-base font-semibold">
              <Icon className="size-4 text-primary" />{category.label}
            </h2>
            {type !== "business" && <label className="flex items-center gap-2 text-sm">
              Bank
              <select className="h-9 rounded-md border border-input bg-card px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={category.label + " bank"} value={bank} onChange={e => selectBank(type, e.target.value as TemplateBank)}>
                {Object.entries(TEMPLATE_BANKS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>}
          </div>
          {generic && <label className="mb-3 flex items-center gap-2 text-sm">
            Background
            <select value={background} aria-label={category.label + " background"} className="h-9 rounded-md border border-input bg-card px-3 shadow-xs"
              onChange={e => setBackgrounds(current => ({ ...current, [type]: e.target.value as CheckBackground }))}>
              {Object.entries(CHECK_BACKGROUNDS).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
            </select>
          </label>}
          {templates.length === 0 ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed bg-card p-4">
            <div>
              <p className="text-sm font-semibold">{type === "business" ? "Business designs" : TEMPLATE_BANKS[bank]}</p>
              <p className="mt-1 text-sm text-muted-foreground" role="status">{type === "business" ? "No business designs are available yet." : "No approved designs available for this bank yet."}</p>
            </div>
            {bank !== DEFAULT_TEMPLATE_BANK && <Button variant="outline" size="sm" onClick={() => selectBank(type, DEFAULT_TEMPLATE_BANK)}>Browse generic designs</Button>}
          </div> : <div className="template-grid">
            {templates.map(template => {
              const items = layoutItemsForTemplate(template);
              return <Card key={template.id} className="template-card flex flex-col" data-testid={`card-template-${template.id}`}>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>{template.name}</CardTitle>
                    <Badge variant="secondary">{category.slots.length} per page</Badge>
                  </div>
                  <CardDescription>{template.description}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-3">
                  <div className="overflow-hidden rounded-md border">
                    {template.thumbnail ? <img src={template.thumbnail} alt={template.name + " thumbnail"} className="template-design-preview" style={{ aspectRatio: template.dimensions.width + " / " + template.dimensions.height }} /> : <svg className="template-design-preview" viewBox={`0 0 ${template.dimensions.width} ${template.dimensions.height}`} role="img" aria-label={template.name + " preview"}>
                      <rect width={template.dimensions.width} height={template.dimensions.height} fill={generic ? CHECK_BACKGROUNDS[background].color : "#FFFFFF"} />
                      {generic && background === "minimal" && <path d="M18 14H594" stroke="#BCC6D0" strokeWidth="1" />}
                      {template.artwork && <image href={template.artwork} width={template.dimensions.width} height={template.dimensions.height - template.dimensions.micrBand} />}
                      <LayoutArtwork items={items} layout={defaultCheckLayout(items)} accent={template.design?.accent} />
                    </svg>}
                  </div>
                  <Button variant="outline" className="mt-auto w-full justify-between" onClick={() => navigate("/new-check?template=" + encodeURIComponent(template.id) + (generic ? "&background=" + background : template.artwork ? "&background=white" : ""))}
                    data-testid={`button-use-template-${template.id}`}>Use template <ArrowRight /></Button>
                </CardContent>
              </Card>;
            })}
          </div>}
        </section>;
      })}
    </div>
  </div>;
}
