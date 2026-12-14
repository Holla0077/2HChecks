import type { OrderWorkflow } from "@/lib/orderWorkflow";
import { resolveTemplate } from "@/lib/templateRegistry";
import { usePrintOptions } from "@/hooks/usePrintOptions";
import { PrintModeSelector } from "@/components/PrintModeSelector";
import { useState, useEffect, useRef } from "react";
import { useLocation, useSearch } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Upload, Eye, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createEmptyCheckData, saveOrder, type CheckData, getSavedOrders, updateOrder } from "@/lib/checkTypes";
import { validateRoutingNumber } from "@/lib/micrGenerator";
import { SimpleMicrEditor } from "@/components/SimpleMicrEditor";
import { useToast } from "@/hooks/use-toast";

/* ─── Enhanced number‑to‑words (without "Dollars" suffix) ─── */
function numberToWordsForCashier(num: number): string {
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
  const teens = ["Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const thousands = ["", "Thousand", "Million"];

  function convert(n: number): string {
    if (n === 0) return "";
    if (n < 10) return ones[n] + " ";
    if (n < 20) return teens[n - 10] + " ";
    if (n < 100) return tens[Math.floor(n / 10)] + " " + convert(n % 10);
    if (n < 1000) return ones[Math.floor(n / 100)] + " Hundred " + convert(n % 100);
    for (let i = 0; i < thousands.length; i++) {
      const divisor = Math.pow(1000, i + 1);
      if (n < divisor * 1000) {
        return convert(Math.floor(n / divisor)) + thousands[i] + " " + convert(n % divisor);
      }
    }
    return "";
  }

  const dollars = Math.floor(num);
  const cents = Math.round((num - dollars) * 100);
  let result = convert(dollars).trim();
  if (result === "") result = "Zero";
  result += " and " + String(cents).padStart(2, '0') + "/100";
  return result;
}

/* ─── Schema ─── */
const cashierCheckSchema = z.object({
  // Remitter (purchaser) info
  remitterName: z.string().optional(),
  remitterAddress: z.string().optional(),
  remitterCity: z.string().optional(),
  remitterState: z.string().optional(),
  remitterZip: z.string().optional(),
  // Bank details
  bankName: z.string().min(1, "Bank name is required"),
  bankAddress: z.string().optional(),
  bankPhone: z.string().optional(),
  bankFax: z.string().optional(),
  // Bank account info
  routingNumber: z.string().regex(/^\d{9}$/, "Enter a 9-digit routing number").refine(value => value !== "000000000" && validateRoutingNumber(value), "Enter a valid routing number"),
  accountNumber: z.string().regex(/^\d{4,17}$/, "Enter 4–17 digits"),
  fractionalRouting: z.string().optional(),
  // Check settings
  startingCheckNumber: z.coerce.number().min(1).max(9999999999), // up to 10 digits
  // Payee / Amount
  payeeName: z.string().optional(),
  amountNumeric: z.string().optional(),
  date: z.string().optional(),
});

type CashierCheckFormValues = z.infer<typeof cashierCheckSchema>;

export default function CashierCheckBuilder({ workflow }: { workflow?: OrderWorkflow } = {}) {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const { toast } = useToast();
  const requestedBackground = workflow ? workflow.background : params.has("edit") ? undefined : params.get("background");
  const printOptions = usePrintOptions(requestedBackground);

  const bankLogoInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);

  const [bankLogoDataUrl, setBankLogoDataUrl] = useState<string | undefined>();
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | undefined>();
  const [customMicrFormat, setCustomMicrFormat] = useState<string | null>(null);
  const [amountWords, setAmountWords] = useState('');

  const editId = workflow ? null : params.get("edit");
  const savedId = editId ?? workflow?.savedId;
  const isEditing = !!editId;
  const template = resolveTemplate(editId ? getSavedOrders().find(order => order.id === editId)?.checkData.templateId : workflow?.templateId ?? params.get("template"), "cashier");
  const previousBackground = useRef(workflow?.background);
  useEffect(() => {
    if (!workflow?.background || previousBackground.current === workflow.background) return;
    previousBackground.current = workflow.background;
    printOptions.selectBackground(workflow.background);
    printOptions.setPrintMode("background");
  }, [workflow?.background]);
  const goBack = workflow?.onBack ?? (() => setLocation("/templates"));

  const form = useForm<CashierCheckFormValues>({
    resolver: zodResolver(cashierCheckSchema),
    defaultValues: {
      remitterName: "",
      remitterAddress: "",
      remitterCity: "",
      remitterState: "",
      remitterZip: "",
      bankName: "",
      bankAddress: "",
      bankPhone: "",
      bankFax: "",
      routingNumber: "",
      accountNumber: "",
      fractionalRouting: "",
      startingCheckNumber: 1000001, // 7‑digit start typical for cashier's
      payeeName: "",
      amountNumeric: "",
      date: "",
    },
  });

  // Load existing order for editing
  useEffect(() => {
    if (!editId) return;
    const orders = getSavedOrders();
    const order = orders.find(o => o.id === editId);
    if (!order || order.checkData.checkType !== "cashier") {
      toast({ title: "Order not found or not a cashier's check", variant: "destructive" });
      setLocation("/templates");
      return;
    }
    const d = order.checkData;
    form.reset({
      remitterName: d.accountHolderName || "", // use existing fields for remitter
      remitterAddress: d.address || "",
      remitterCity: d.city || "",
      remitterState: d.state || "",
      remitterZip: d.zip || "",
      bankName: d.bankName || "",
      bankAddress: d.bankAddress || "",
      bankPhone: (d as any).phone || "",
      bankFax: (d as any).fax || "",
      routingNumber: d.routingNumber,
      accountNumber: d.accountNumber,
      fractionalRouting: d.customFractionalRouting || "",
      startingCheckNumber: d.startingCheckNumber,
      payeeName: d.payeeName || "",
      amountNumeric: d.amountNumeric || "",
      date: d.date || "",
    });
    setBankLogoDataUrl((d as any).bankLogoDataUrl);
    setSignatureDataUrl(d.signatureDataUrl);
    setAmountWords(d.amountWords || "");
    printOptions.setPrintMode(d.printMode || 'blank');
    printOptions.restoreBackground(d.backgroundStyle, d.backgroundColor, d.backgroundImage);
    setCustomMicrFormat(d.customMicrFormat || null);
  }, [editId]);

  // Auto‑convert amount numeric to words
  useEffect(() => {
    const val = form.watch("amountNumeric");
    if (val && !isNaN(parseFloat(val))) {
      setAmountWords(numberToWordsForCashier(parseFloat(val)));
    } else {
      setAmountWords("");
    }
  }, [form.watch("amountNumeric")]);

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>, setter: (url: string) => void) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setter(ev.target?.result as string);
    reader.readAsDataURL(file);
  }

  function reportSaveFailure() {
    toast({ title: "Could not save the order", description: "Check that local order storage is available and try again.", variant: "destructive" });
    return false;
  }

  async function onSubmit(values: CashierCheckFormValues) {
    // Re‑use existing account holder fields for remitter info
    const checkData: CheckData = {
      id: savedId ?? crypto.randomUUID(),
      createdAt: savedId
        ? (getSavedOrders().find(o => o.id === savedId)?.checkData.createdAt || new Date().toISOString())
        : new Date().toISOString(),
      checkType: "cashier",
      templateId: template.id,
      // Remitter info stored in standard fields
      accountHolderName: values.remitterName || "",
      address: values.remitterAddress || "",
      city: values.remitterCity || "",
      state: values.remitterState || "",
      zip: values.remitterZip || "",
      bankName: values.bankName,
      bankAddress: values.bankAddress || "",
      phone: values.bankPhone || undefined,
      fax: values.bankFax || undefined,
      routingNumber: values.routingNumber,
      accountNumber: values.accountNumber,
      startingCheckNumber: values.startingCheckNumber,
      customFractionalRouting: values.fractionalRouting || undefined,
      payeeName: values.payeeName || undefined,
      amountNumeric: values.amountNumeric || undefined,
      amountWords: amountWords || undefined,
      date: values.date || undefined,
      quantity: 1, // always 1 per page for cashier's
      printMode: printOptions.printMode,
      backgroundColor: printOptions.backgroundColor,
      backgroundStyle: printOptions.backgroundStyle,
      backgroundImage: printOptions.backgroundImage,
      customMicrFormat: customMicrFormat || undefined,
      bankLogoDataUrl,
      signatureDataUrl,
    } as any;

    if (savedId) {
      if (!await updateOrder(savedId, checkData).catch(reportSaveFailure)) return;
      toast({ title: "Cashier's check updated!" });
    } else {
      if (!await saveOrder(checkData, "draft").catch(reportSaveFailure)) return;
      toast({ title: "Cashier's check saved!" });
    }
    if (workflow) {
      const saved = getSavedOrders().find(order => order.id === checkData.id);
      if (saved) workflow.onSaved(saved);
    } else {
      setLocation("/preview/" + checkData.id);
    }
  }

  return (
    <div className="workspace-page">
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" size="icon" aria-label={workflow ? "Back to designs" : "Back to templates"} onClick={goBack}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold">
            {isEditing ? "Edit Cashier’s Check" : "Cashier’s Check Builder"}
          </h1>
          <p className="text-muted-foreground text-sm">{template.name} · One check per page</p>
        </div>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="workspace-builder">

          {/* Bank Details */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Bank Details</CardTitle>
              <CardDescription>Issuing bank information</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField name="bankName" render={({ field }) => (
                <FormItem>
                  <FormLabel>Bank Name *</FormLabel>
                  <FormControl><Input placeholder="First National Bank" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField name="bankAddress" render={({ field }) => (
                <FormItem>
                  <FormLabel>Bank Address</FormLabel>
                  <FormControl><Input placeholder="123 Finance Ave, New York" {...field} value={field.value || ""} /></FormControl>
                </FormItem>
              )} />
              <div className="grid grid-cols-2 gap-4">
                <FormField name="bankPhone" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Phone</FormLabel>
                    <FormControl><Input placeholder="(800) 555-0199" {...field} value={field.value || ""} /></FormControl>
                  </FormItem>
                )} />
                <FormField name="bankFax" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fax</FormLabel>
                    <FormControl><Input placeholder="(800) 555-0198" {...field} value={field.value || ""} /></FormControl>
                  </FormItem>
                )} />
              </div>
              {/* Bank Logo */}
              <div>
                <Label>Bank Logo (optional)</Label>
                <div className="border-2 border-dashed rounded-lg p-4 cursor-pointer hover:border-primary/50 transition-colors text-center"
                  onClick={() => bankLogoInputRef.current?.click()}>
                  {bankLogoDataUrl ? (
                    <img src={bankLogoDataUrl} alt="Bank Logo" className="max-h-16 mx-auto object-contain" />
                  ) : (
                    <><Upload className="w-6 h-6 mx-auto mb-2 text-muted-foreground" /><p className="text-xs text-muted-foreground">Upload bank logo</p></>
                  )}
                </div>
                <input ref={bankLogoInputRef} type="file" accept="image/*" className="hidden"
                  onChange={(e) => handleImageUpload(e, setBankLogoDataUrl)} />
                {bankLogoDataUrl && (
                  <Button variant="ghost" size="sm" className="mt-1 text-destructive"
                    onClick={() => setBankLogoDataUrl(undefined)} type="button">Remove</Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Remitter Information */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Remitter (Purchaser)</CardTitle>
              <CardDescription>Person or company purchasing the cashier's check</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField name="remitterName" render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl><Input placeholder="John Doe" {...field} value={field.value || ""} /></FormControl>
                </FormItem>
              )} />
              <FormField name="remitterAddress" render={({ field }) => (
                <FormItem>
                  <FormLabel>Street Address</FormLabel>
                  <FormControl><Input placeholder="123 Main St" {...field} value={field.value || ""} /></FormControl>
                </FormItem>
              )} />
              <div className="grid grid-cols-3 gap-3">
                <FormField name="remitterCity" render={({ field }) => (
                  <FormItem className="col-span-1">
                    <FormLabel>City</FormLabel>
                    <FormControl><Input placeholder="New York" {...field} value={field.value || ""} /></FormControl>
                  </FormItem>
                )} />
                <FormField name="remitterState" render={({ field }) => (
                  <FormItem>
                    <FormLabel>State</FormLabel>
                    <FormControl><Input placeholder="NY" maxLength={2} {...field} value={field.value || ""} /></FormControl>
                  </FormItem>
                )} />
                <FormField name="remitterZip" render={({ field }) => (
                  <FormItem>
                    <FormLabel>ZIP</FormLabel>
                    <FormControl><Input placeholder="10001" maxLength={10} {...field} value={field.value || ""} /></FormControl>
                  </FormItem>
                )} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">Bank Account Information</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField name="routingNumber" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Routing Number</FormLabel>
                    <FormControl><Input inputMode="numeric" maxLength={9} {...field}
                      onChange={event => field.onChange(event.target.value.replace(/\D/g, ""))} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField name="accountNumber" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Account Number</FormLabel>
                    <FormControl><Input inputMode="numeric" maxLength={17} {...field}
                      onChange={event => field.onChange(event.target.value.replace(/\D/g, ""))} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <FormField name="fractionalRouting" render={({ field }) => (
                <FormItem>
                  <FormLabel>Fractional Routing Number (optional)</FormLabel>
                  <FormControl><Input {...field} value={field.value ?? ""} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </CardContent>
          </Card>

          {/* Check Settings */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Check Settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm font-medium">Check Type</Label>
                  <Select value="cashier" disabled>
                    <SelectTrigger><SelectValue>Cashier's Check</SelectValue></SelectTrigger>
                    <SelectContent><SelectItem value="cashier">Cashier's Check</SelectItem></SelectContent>
                  </Select>
                  <p className="text-xs text-amber-600 mt-1">Locked</p>
                </div>
                <FormField name="startingCheckNumber" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Starting Check Number</FormLabel>
                    <FormControl><Input type="number" min={1} max={9999999999} {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <div>
                <Label className="text-sm font-medium">Checks Per Page</Label>
                <Select value="1-per-page" disabled>
                  <SelectTrigger><SelectValue>1 per page (centered)</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1-per-page">1 per page (centered)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">Cashier’s checks are one per page.</p>
              </div>
            </CardContent>
          </Card>

          <SimpleMicrEditor routingNumber={form.watch("routingNumber")} accountNumber={form.watch("accountNumber")}
            checkNumber={form.watch("startingCheckNumber")} checkType="cashier"
            onCustomFormatChange={setCustomMicrFormat} initialPadding={9} />

          {/* Fillable Check Details */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Payee & Amount</CardTitle>
              <CardDescription>Details printed on the check</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField name="date" render={({ field }) => (
                <FormItem><FormLabel>Date</FormLabel>
                  <FormControl><Input type="date" {...field} value={field.value || ""} /></FormControl>
                </FormItem>
              )} />
              <FormField name="payeeName" render={({ field }) => (
                <FormItem><FormLabel>Pay to the Order of</FormLabel>
                  <FormControl><Input placeholder="John Doe" {...field} value={field.value || ""} /></FormControl>
                </FormItem>
              )} />
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Amount ($)</Label>
                  <Input
                    value={form.watch("amountNumeric") || ""}
                    onChange={(e) => form.setValue("amountNumeric", e.target.value)}
                    placeholder="2,500.00"
                  />
                </div>
                <div>
                  <Label>Amount in Words (auto)</Label>
                  <Input value={amountWords} readOnly className="bg-muted" />
                </div>
              </div>
              <div>
                <Label>Authorized Signature (bank officer)</Label>
                <div className="border-2 border-dashed rounded-lg p-4 cursor-pointer hover:border-primary/50 transition-colors text-center"
                  onClick={() => signatureInputRef.current?.click()}>
                  {signatureDataUrl ? (
                    <img src={signatureDataUrl} alt="Signature" className="max-h-12 mx-auto object-contain" />
                  ) : (
                    <><Upload className="w-6 h-6 mx-auto mb-2 text-muted-foreground" /><p className="text-xs">Upload signature image</p></>
                  )}
                </div>
                <input ref={signatureInputRef} type="file" accept="image/*" className="hidden"
                  onChange={(e) => handleImageUpload(e, setSignatureDataUrl)} />
                {signatureDataUrl && (
                  <Button variant="ghost" size="sm" className="mt-1 text-destructive"
                    onClick={() => setSignatureDataUrl(undefined)} type="button">Remove</Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Print Options */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Print Options</CardTitle>
              <CardDescription>Choose how your check will be printed</CardDescription>
            </CardHeader>
            <CardContent>
              <PrintModeSelector {...printOptions} />
            </CardContent>
          </Card>

          {/* Security notice */}
          <Card className="border-blue-200 bg-blue-50/50">
            <CardContent className="py-3 px-4 flex gap-2">
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <p className="text-xs text-blue-700">
                Security features: microprint border, guilloché pattern, watermark warning, and chemical wash detection.
              </p>
            </CardContent>
          </Card>

          <div className="flex gap-3">
            <Button type="submit" size="lg" className="flex-1">
              <Eye className="w-4 h-4 mr-2" /> {isEditing ? "Save Changes" : "Save & Preview"}
            </Button>
            <Button type="button" variant="outline" size="lg" onClick={goBack}>{workflow ? "Change design" : "Cancel"}</Button>
          </div>
        </form>
      </Form>
    </div>
  );
}