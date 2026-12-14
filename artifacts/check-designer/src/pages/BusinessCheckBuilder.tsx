import type { OrderWorkflow } from "@/lib/orderWorkflow";
import { resolveTemplate } from "@/lib/templateRegistry";
import { usePrintOptions } from "@/hooks/usePrintOptions";
import { PrintModeSelector } from "@/components/PrintModeSelector";
import { useState, useEffect, useRef } from "react";
import { useLocation, useSearch } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Upload, Eye, AlertTriangle, CheckCircle, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createEmptyCheckData, saveOrder, type CheckData, getSavedOrders, updateOrder } from "@/lib/checkTypes";
import { validateRoutingNumber } from "@/lib/micrGenerator";
import { useToast } from "@/hooks/use-toast";
import { SimpleMicrEditor } from '@/components/SimpleMicrEditor';

/* ─── Number‑to‑words helper (supports up to 999,999,999.99) ─── */
function numberToWords(num: number): string {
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

  if (num === 0) return "Zero Dollars";

  const dollars = Math.floor(num);
  const cents = Math.round((num - dollars) * 100);
  let result = convert(dollars).trim() + " Dollars";
  if (cents > 0) {
    result += " and " + cents + "/100";
  }
  return result;
}

/* ─── Schema (all fields optional except routing/account/check#) ─── */
const businessCheckSchema = z.object({
  accountHolderName: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  zip: z.string().optional(),
  phone: z.string().optional(),
  fax: z.string().optional(),
  bankName: z.string().optional(),
  bankAddress: z.string().optional(),
  routingNumber: z.string().regex(/^\d{9}$/, "Routing number must be exactly 9 digits")
    .refine((r) => validateRoutingNumber(r), "Invalid routing number"),
  accountNumber: z.string().min(4).max(17).regex(/^\d+$/, "Account number must contain only digits"),
  startingCheckNumber: z.coerce.number().min(1).max(999999999),
  checksPerPage: z.enum(["1-top", "2-top-middle", "3-per-page", "1-middle"]),
  customFractionalRouting: z.string().optional(),
  payeeName: z.string().optional(),
  payeeAddress: z.string().optional(),
  date: z.string().optional(),
  amountNumeric: z.string().optional(),
});

type BusinessCheckFormValues = z.infer<typeof businessCheckSchema>;

export default function BusinessCheckBuilder({ workflow }: { workflow?: OrderWorkflow } = {}) {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const { toast } = useToast();
  const requestedBackground = workflow ? workflow.background : params.has("edit") ? undefined : params.get("background");
  const printOptions = usePrintOptions(requestedBackground);

  // File upload refs
  const businessLogoInputRef = useRef<HTMLInputElement>(null);
  const bankLogoInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);

  const [businessLogoDataUrl, setBusinessLogoDataUrl] = useState<string | undefined>();
  const [bankLogoDataUrl, setBankLogoDataUrl] = useState<string | undefined>();
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | undefined>();
  const [routingValid, setRoutingValid] = useState<boolean | null>(null);
  const [customMicrFormat, setCustomMicrFormat] = useState<string | null>(null);
  const [amountWords, setAmountWords] = useState('');

  const editId = workflow ? null : params.get("edit");
  const savedId = editId ?? workflow?.savedId;
  const isEditing = !!editId;
  const template = resolveTemplate(editId ? getSavedOrders().find(order => order.id === editId)?.checkData.templateId : workflow?.templateId ?? params.get("template"), "business");
  const previousBackground = useRef(workflow?.background);
  useEffect(() => {
    if (!workflow?.background || previousBackground.current === workflow.background) return;
    previousBackground.current = workflow.background;
    printOptions.selectBackground(workflow.background);
    printOptions.setPrintMode("background");
  }, [workflow?.background]);
  const goBack = workflow?.onBack ?? (() => setLocation("/templates"));

  const form = useForm<BusinessCheckFormValues>({
    resolver: zodResolver(businessCheckSchema),
    defaultValues: {
      accountHolderName: "",
      address: "",
      city: "",
      state: "",
      zip: "",
      phone: "",
      fax: "",
      bankName: "",
      bankAddress: "",
      routingNumber: "",
      accountNumber: "",
      startingCheckNumber: 1001,
      checksPerPage: "3-per-page",
      customFractionalRouting: "",
      payeeName: "",
      payeeAddress: "",
      date: "",
      amountNumeric: "",
    },
  });

  // Load existing order for edit
  useEffect(() => {
    if (!editId) return;
    const orders = getSavedOrders();
    const order = orders.find(o => o.id === editId);
    if (!order) {
      toast({ title: "Order not found", variant: "destructive" });
      setLocation("/templates");
      return;
    }
    if (order.checkData.checkType !== "business") {
      toast({ title: "This order is not a business check", variant: "destructive" });
      setLocation("/templates");
      return;
    }
    const d = order.checkData;
    form.reset({
      accountHolderName: d.accountHolderName || "",
      address: d.address || "",
      city: d.city || "",
      state: d.state || "",
      zip: d.zip || "",
      phone: (d as any).phone || "",
      fax: (d as any).fax || "",
      bankName: d.bankName || "",
      bankAddress: d.bankAddress || "",
      routingNumber: d.routingNumber,
      accountNumber: d.accountNumber,
      startingCheckNumber: d.startingCheckNumber,
      checksPerPage: (d as any).checksPerPage || "3-per-page",
      customFractionalRouting: d.customFractionalRouting || "",
      payeeName: d.payeeName || "",
      payeeAddress: (d as any).payeeAddress || "",
      date: d.date || "",
      amountNumeric: d.amountNumeric || "",
    });
    setBusinessLogoDataUrl(d.logoDataUrl);   // re-use logoDataUrl for business logo
    setBankLogoDataUrl((d as any).bankLogoDataUrl);
    setSignatureDataUrl(d.signatureDataUrl);
    setAmountWords(d.amountWords || "");
    printOptions.setPrintMode(d.printMode || 'blank');
    printOptions.restoreBackground(d.backgroundStyle, d.backgroundColor, d.backgroundImage);
    setCustomMicrFormat(d.customMicrFormat || null);
  }, [editId]);

  // Auto‑convert numeric amount to words
  useEffect(() => {
    const val = form.watch("amountNumeric");
    if (val && !isNaN(parseFloat(val))) {
      setAmountWords(numberToWords(parseFloat(val)));
    } else {
      setAmountWords("");
    }
  }, [form.watch("amountNumeric")]);

  function handleRoutingChange(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 9);
    form.setValue("routingNumber", digits);
    setRoutingValid(digits.length === 9 ? validateRoutingNumber(digits) : null);
  }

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

  async function onSubmit(values: BusinessCheckFormValues) {
    const checkData: CheckData = {
      ...values,
      id: savedId ?? crypto.randomUUID(),
      createdAt: savedId
        ? (getSavedOrders().find(o => o.id === savedId)?.checkData.createdAt || new Date().toISOString())
        : new Date().toISOString(),
      checkType: "business",
      templateId: template.id,
      logoDataUrl: businessLogoDataUrl,
      signatureDataUrl: signatureDataUrl,
      bankLogoDataUrl: bankLogoDataUrl,
      printMode: printOptions.printMode,
      backgroundColor: printOptions.backgroundColor,
      backgroundStyle: printOptions.backgroundStyle,
      backgroundImage: printOptions.backgroundImage,
      customMicrFormat: customMicrFormat || undefined,
      payeeName: values.payeeName || undefined,
      payeeAddress: values.payeeAddress || undefined,
      amountNumeric: values.amountNumeric || undefined,
      amountWords: amountWords || undefined,
      date: values.date || undefined,
      quantity: values.checksPerPage === "3-per-page" ? 3 : values.checksPerPage === "2-top-middle" ? 2 : 1,
      memoDefault: undefined,   // business checks can have memo? We'll keep optional later
      phone: values.phone || undefined,
      fax: values.fax || undefined,
      checksPerPage: values.checksPerPage,
    } as any;

    if (savedId) {
      if (!await updateOrder(savedId, checkData).catch(reportSaveFailure)) return;
      toast({ title: "Check updated!" });
    } else {
      if (!await saveOrder(checkData, "draft").catch(reportSaveFailure)) return;
      toast({ title: "Check saved!" });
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
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" size="icon" aria-label={workflow ? "Back to designs" : "Back to templates"} onClick={goBack}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold">
            {isEditing ? "Edit Business Check" : "Business Check Builder"}
          </h1>
          <p className="text-muted-foreground text-sm">{template.name} ·
            Fillable payee & amount fields, optional logos
          </p>
        </div>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="workspace-builder">

          {/* Account Holder (all optional) */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Account Holder</CardTitle>
              <CardDescription>Business information (all fields optional)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField name="accountHolderName" render={({ field }) => (
                <FormItem>
                  <FormLabel>Company / Business Name</FormLabel>
                  <FormControl><Input placeholder="Acme Corp." {...field} value={field.value || ""} /></FormControl>
                </FormItem>
              )} />
              <FormField name="address" render={({ field }) => (
                <FormItem>
                  <FormLabel>Street Address</FormLabel>
                  <FormControl><Input placeholder="123 Main St" {...field} value={field.value || ""} /></FormControl>
                </FormItem>
              )} />
              <div className="grid grid-cols-3 gap-3">
                <FormField name="city" render={({ field }) => (
                  <FormItem className="col-span-1">
                    <FormLabel>City</FormLabel>
                    <FormControl><Input placeholder="New York" {...field} value={field.value || ""} /></FormControl>
                  </FormItem>
                )} />
                <FormField name="state" render={({ field }) => (
                  <FormItem>
                    <FormLabel>State</FormLabel>
                    <FormControl><Input placeholder="NY" maxLength={2} {...field} value={field.value || ""} /></FormControl>
                  </FormItem>
                )} />
                <FormField name="zip" render={({ field }) => (
                  <FormItem>
                    <FormLabel>ZIP</FormLabel>
                    <FormControl><Input placeholder="10001" maxLength={10} {...field} value={field.value || ""} /></FormControl>
                  </FormItem>
                )} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField name="phone" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Phone (optional)</FormLabel>
                    <FormControl><Input placeholder="(555) 123-4567" {...field} value={field.value || ""} /></FormControl>
                  </FormItem>
                )} />
                <FormField name="fax" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fax (optional)</FormLabel>
                    <FormControl><Input placeholder="(555) 987-6543" {...field} value={field.value || ""} /></FormControl>
                  </FormItem>
                )} />
              </div>
              {/* Business logo upload */}
              <div>
                <Label>Business Logo (optional)</Label>
                <div
                  className="border-2 border-dashed rounded-lg p-4 cursor-pointer hover:border-primary/50 transition-colors text-center"
                  onClick={() => businessLogoInputRef.current?.click()}
                >
                  {businessLogoDataUrl ? (
                    <img src={businessLogoDataUrl} alt="Logo" className="max-h-16 mx-auto object-contain" />
                  ) : (
                    <><Upload className="w-6 h-6 mx-auto mb-2 text-muted-foreground" /><p className="text-xs text-muted-foreground">Upload PNG/JPG</p></>
                  )}
                </div>
                <input ref={businessLogoInputRef} type="file" accept="image/*" className="hidden"
                  onChange={(e) => handleImageUpload(e, setBusinessLogoDataUrl)} />
                {businessLogoDataUrl && (
                  <Button variant="ghost" size="sm" className="mt-1 text-destructive"
                    onClick={() => setBusinessLogoDataUrl(undefined)} type="button">Remove</Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Bank Information (same as personal, optional bank name) */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Bank Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField name="bankName" render={({ field }) => (
                <FormItem>
                  <FormLabel>Bank Name (optional)</FormLabel>
                  <FormControl><Input placeholder="First National Bank" {...field} value={field.value || ""} /></FormControl>
                </FormItem>
              )} />
              <FormField name="bankAddress" render={({ field }) => (
                <FormItem>
                  <FormLabel>Bank Address (optional)</FormLabel>
                  <FormControl><Input placeholder="456 Bank Ave" {...field} value={field.value || ""} /></FormControl>
                </FormItem>
              )} />
              {/* Bank logo upload */}
              <div>
                <Label>Bank Logo (optional)</Label>
                <div className="border-2 border-dashed rounded-lg p-4 cursor-pointer hover:border-primary/50 transition-colors text-center"
                  onClick={() => bankLogoInputRef.current?.click()}>
                  {bankLogoDataUrl ? (
                    <img src={bankLogoDataUrl} alt="Bank Logo" className="max-h-16 mx-auto object-contain" />
                  ) : (
                    <><Upload className="w-6 h-6 mx-auto mb-2 text-muted-foreground" /><p className="text-xs text-muted-foreground">Click to upload</p></>
                  )}
                </div>
                <input ref={bankLogoInputRef} type="file" accept="image/*" className="hidden"
                  onChange={(e) => handleImageUpload(e, setBankLogoDataUrl)} />
                {bankLogoDataUrl && (
                  <Button variant="ghost" size="sm" className="mt-1 text-destructive"
                    onClick={() => setBankLogoDataUrl(undefined)} type="button">Remove</Button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField name="routingNumber" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-1">
                      Routing Number
                      {routingValid === true && <CheckCircle className="w-3.5 h-3.5 text-green-600" />}
                      {routingValid === false && <AlertTriangle className="w-3.5 h-3.5 text-destructive" />}
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="9 digits" maxLength={9} {...field} onChange={(e) => handleRoutingChange(e.target.value)} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField name="accountNumber" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Account Number</FormLabel>
                    <FormControl>
                      <Input placeholder="4–17 digits" maxLength={17} {...field}
                        onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ""))} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <FormField name="customFractionalRouting" render={({ field }) => (
                <FormItem>
                  <FormLabel>Fractional Routing Number (optional)</FormLabel>
                  <FormControl><Input placeholder="12-34/5678" {...field} value={field.value || ""} /></FormControl>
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
      {/* Locked check type – uses plain Label, NOT FormLabel */}
      <div>
        <Label className="text-sm font-medium">Check Type</Label>
        <Select value="business" disabled>
          <SelectTrigger>
            <SelectValue>Business</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="business">Business</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-xs text-amber-600 mt-1">Locked</p>
      </div>

      <FormField
        control={form.control}
        name="startingCheckNumber"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Starting Check Number</FormLabel>
            <FormControl>
              <Input type="number" min={1} max={999999999} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>

    <FormField
      control={form.control}
      name="checksPerPage"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Checks Per Page</FormLabel>
          <Select onValueChange={field.onChange} value={field.value}>
            <FormControl>
              <SelectTrigger>
                <SelectValue placeholder="Select layout" />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              <SelectItem value="1-top">Top Only (1 per page)</SelectItem>
              <SelectItem value="2-top-middle">Top + Middle (2 per page)</SelectItem>
              <SelectItem value="3-per-page">3 per page</SelectItem>
              <SelectItem value="1-middle">Middle Only (1 per page)</SelectItem>
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  </CardContent>
</Card>

          {/* MICR Editor (9‑digit check number padding, centered) */}
          <SimpleMicrEditor
            routingNumber={form.watch('routingNumber')}
            accountNumber={form.watch('accountNumber')}
            checkNumber={form.watch('startingCheckNumber')}
            checkType="business"
            onCustomFormatChange={setCustomMicrFormat}
            initialPadding={9}   // force 9‑digit check number
          />

          {/* Fillable Check Details */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Check Details (fillable)</CardTitle>
              <CardDescription>Payee and amount information printed on the check</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField name="date" render={({ field }) => (
                <FormItem>
                  <FormLabel>Date</FormLabel>
                  <FormControl><Input type="date" {...field} value={field.value || ""} /></FormControl>
                </FormItem>
              )} />
              <FormField name="payeeName" render={({ field }) => (
                <FormItem>
                  <FormLabel>Payee Name</FormLabel>
                  <FormControl><Input placeholder="John Doe or Company" {...field} value={field.value || ""} /></FormControl>
                </FormItem>
              )} />
              <FormField name="payeeAddress" render={({ field }) => (
                <FormItem>
                  <FormLabel>Payee Address (optional)</FormLabel>
                  <FormControl><Input placeholder="Address" {...field} value={field.value || ""} /></FormControl>
                </FormItem>
              )} />
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Amount ($)</Label>
                  <Input
                    value={form.watch("amountNumeric") || ""}
                    onChange={(e) => form.setValue("amountNumeric", e.target.value)}
                    placeholder="1,234.56"
                  />
                </div>
                <div>
                  <Label>Amount in Words (auto)</Label>
                  <Input value={amountWords} readOnly className="bg-muted" />
                </div>
              </div>
              {/* Signature upload (for authorized signature) */}
              <div>
                <Label>Authorized Signature (optional)</Label>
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
              <p className="text-xs text-blue-700">Security features applied: microprint border, chemical wash warning</p>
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