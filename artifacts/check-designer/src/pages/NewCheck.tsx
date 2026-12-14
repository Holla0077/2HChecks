import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Building2, Landmark, Wallet } from "lucide-react";
import { useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { LayoutArtwork } from "@/components/LayoutArtwork";
import { CHECK_BACKGROUNDS, DEFAULT_BACKGROUND, isCheckBackground, type CheckBackground } from "@/lib/checkBackgrounds";
import { defaultCheckLayout, layoutItemsForTemplate } from "@/lib/checkLayout";
import type { CheckType, SavedOrder } from "@/lib/checkTypes";
import { availableTemplates, DEFAULT_TEMPLATE_BANK, TEMPLATE_BANKS, TEMPLATE_CATEGORIES, templatesForBank, type TemplateBank } from "@/lib/templateRegistry";
import PersonalCheckBuilder from "./PersonalCheckBuilder";
import BusinessCheckBuilder from "./BusinessCheckBuilder";
import CashierCheckBuilder from "./CashierCheckBuilder";
import { OrderPdf } from "./PrintPreview";

const builders = { personal: PersonalCheckBuilder, business: BusinessCheckBuilder, cashier: CashierCheckBuilder };
const icons = { personal: Wallet, business: Building2, cashier: Landmark };
const categories = Object.keys(TEMPLATE_CATEGORIES) as CheckType[];
const steps = ["Category", "Bank", "Design", "Order details", "Preview & print"];
type BuilderChoice = { templateId: string; background?: CheckBackground; savedId?: string };

function startFromLink(query: string) {
  const params = new URLSearchParams(query);
  const template = availableTemplates().find(item => item.id === params.get("template"));
  const bank = template?.bank ?? DEFAULT_TEMPLATE_BANK;
  const requested = params.get("background");
  const background = isCheckBackground(requested) ? requested : DEFAULT_BACKGROUND;
  const type = template?.checkType ?? "personal";
  const forms: Partial<Record<CheckType, BuilderChoice>> = {};
  if (template) forms[type] = { templateId: template.id, background: bank === DEFAULT_TEMPLATE_BANK ? background : template.artwork ? "white" : undefined };
  return { type, bank, background, forms, stage: template ? 3 : 0 };
}

export default function NewCheck() {
  const search = useSearch();
  const [initial] = useState(() => startFromLink(search));
  const [step, setStep] = useState(initial.stage);
  const [type, setType] = useState<CheckType>(initial.type);
  const [bank, setBank] = useState<TemplateBank>(initial.bank);
  const [background, setBackground] = useState<CheckBackground>(initial.background);
  const [design, setDesign] = useState(initial.forms[initial.type]?.templateId ?? "");
  const [forms, setForms] = useState(initial.forms);
  const [preview, setPreview] = useState<SavedOrder>();
  const usesBankTemplates = type !== "business";
  const designs = templatesForBank(type, usesBankTemplates ? bank : DEFAULT_TEMPLATE_BANK);
  const currentTemplate = designs.find(item => item.id === design);

  useEffect(() => { window.scrollTo(0, 0); }, [step]);

  function chooseType(next: CheckType) {
    setType(next);
    const choice = forms[next];
    const previous = availableTemplates().find(item => item.id === choice?.templateId);
    setBank(next === "business" ? DEFAULT_TEMPLATE_BANK : previous?.bank ?? DEFAULT_TEMPLATE_BANK);
    setBackground(choice?.background ?? DEFAULT_BACKGROUND);
    setDesign(previous?.id ?? "");
  }

  function continueToForm() {
    if (!currentTemplate) return;
    setForms(current => ({ ...current, [type]: {
      templateId: currentTemplate.id,
      background: bank === DEFAULT_TEMPLATE_BANK ? background : currentTemplate.artwork ? "white" : undefined,
      savedId: current[type]?.savedId,
    } }));
    setStep(3);
  }

  return <>
    <div className="workspace-page !pb-0">
      <nav aria-label="New check progress" className="mb-4 flex flex-wrap gap-1.5 text-xs">
        {steps.map((label, index) => ({ label, index })).filter(({ index }) => usesBankTemplates || index !== 1).map(({ label, index }) => <span key={label} aria-current={step === index ? "step" : undefined}
          className={`rounded-md border px-2.5 py-1.5 ${step === index ? "border-primary/25 bg-primary/10 font-semibold text-primary" : "bg-card text-muted-foreground"}`}>
          {index + 1 - (!usesBankTemplates && index > 1 ? 1 : 0)}. {label}
        </span>)}
      </nav>

      {step < 3 && <div className="space-y-4 pb-6">
        <header className="workspace-page-header">
          <h1>{step === 0 ? "Choose a check category" : step === 1 ? "Choose a bank" : "Choose a design"}</h1>
          {step > 0 && <p>{TEMPLATE_CATEGORIES[type].label}{step === 2 && usesBankTemplates ? " · " + TEMPLATE_BANKS[bank] : ""}</p>}
        </header>

        {step === 0 && <fieldset className="grid gap-2 sm:grid-cols-3">
          <legend className="sr-only">Check category</legend>
          {categories.map(category => {
            const Icon = icons[category];
            return <label key={category} className="flex cursor-pointer items-center gap-2 rounded-lg border bg-card p-3 text-sm has-checked:border-primary has-checked:bg-primary/5">
              <input type="radio" name="new-check-category" checked={type === category} onChange={() => chooseType(category)} />
              <Icon className="size-4 text-primary" />{TEMPLATE_CATEGORIES[category].label}
            </label>;
          })}
        </fieldset>}

        {usesBankTemplates && step === 1 && <label className="block max-w-sm space-y-1 text-sm font-medium">Bank or generic designs
          <select value={bank} onChange={event => { setBank(event.target.value as TemplateBank); setDesign(""); }}
            className="block h-10 w-full rounded-md border border-input bg-card px-3">
            {Object.entries(TEMPLATE_BANKS).map(([id, label]) => <option key={id} value={id}>{id === DEFAULT_TEMPLATE_BANK ? "Generic designs (Other Banks)" : label}</option>)}
          </select>
        </label>}

        {step === 2 && <>
          {bank === DEFAULT_TEMPLATE_BANK && <label className="flex items-center gap-2 text-sm">Background
            <select value={background} onChange={e => setBackground(e.target.value as CheckBackground)}
              className="h-9 rounded-md border border-input bg-card px-2">
              {Object.entries(CHECK_BACKGROUNDS).map(([id, option]) => <option key={id} value={id}>{option.label}</option>)}
            </select>
          </label>}
          {designs.length ? <fieldset className="template-grid">
            <legend className="sr-only">Available check designs</legend>
            {designs.map(template => {
              const items = layoutItemsForTemplate(template);
              return <label key={template.id} className="flex min-w-0 cursor-pointer flex-col gap-2 rounded-xl border bg-card p-3 has-checked:border-primary has-checked:ring-1 has-checked:ring-primary" data-testid={`select-design-${template.id}`}>
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <input type="radio" name="new-check-design" checked={design === template.id} onChange={() => setDesign(template.id)} />{template.name}
                </span>
                <span className="text-xs text-muted-foreground">{template.description}</span>
                {template.thumbnail ? <img src={template.thumbnail} alt="" className="template-design-preview rounded border" style={{ aspectRatio: template.dimensions.width + " / " + template.dimensions.height }} />
                  : <svg viewBox={`0 0 ${template.dimensions.width} ${template.dimensions.height}`} className="template-design-preview rounded border" aria-hidden="true">
                    <rect width={template.dimensions.width} height={template.dimensions.height} fill={bank === DEFAULT_TEMPLATE_BANK ? CHECK_BACKGROUNDS[background].color : "#FFFFFF"} />
                    {template.artwork && <image href={template.artwork} width={template.dimensions.width} height={template.dimensions.height - template.dimensions.micrBand} />}
                    <LayoutArtwork items={items} layout={defaultCheckLayout(items)} accent={template.design?.accent} />
                  </svg>}
              </label>;
            })}
          </fieldset> : <p className="rounded-lg border bg-card p-4 text-sm" role="status">{usesBankTemplates ? "No approved designs are available for this bank yet. Go back to choose another bank or generic designs." : "No business designs are available yet."}</p>}
        </>}

        <div className="flex flex-wrap gap-2">
          {step > 0 && <Button variant="outline" onClick={() => setStep(step === 2 && !usesBankTemplates ? 0 : step - 1)}><ArrowLeft /> Back</Button>}
          <Button disabled={step === 2 && !currentTemplate} onClick={() => step === 2 ? continueToForm() : setStep(step === 0 && !usesBankTemplates ? 2 : step + 1)}>
            {step === 0 && usesBankTemplates ? "Continue to banks" : step < 2 ? "Browse designs" : "Continue to order form"} <ArrowRight />
          </Button>
        </div>
      </div>}
    </div>

    {categories.map(category => {
      const choice = forms[category];
      if (!choice) return null;
      const Builder = builders[category];
      return <div key={category} hidden={step !== 3 || category !== type}>
        <Builder workflow={{ ...choice, onBack: () => setStep(2), onSaved: order => {
          setForms(current => ({ ...current, [category]: { ...choice, savedId: order.id } }));
          setPreview(order);
          setStep(4);
        } }} />
      </div>;
    })}
    {step === 4 && preview && <OrderPdf order={preview} onBack={() => setStep(3)} />}
  </>;
}
