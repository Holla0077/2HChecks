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
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createEmptyCheckData, saveOrder, CHECK_TEMPLATES, type CheckData, getSavedOrders, updateOrder } from "@/lib/checkTypes";
import { validateRoutingNumber } from "@/lib/micrGenerator";
import { useToast } from "@/hooks/use-toast";
import { SimpleMicrEditor } from '@/components/SimpleMicrEditor';
import { FillableFieldsEditor } from '@/components/FillableFieldsEditor';

const checkSchema = z.object({
  accountHolderName: z.string().min(1, "Name is required"),
  address: z.string().min(1, "Address is required"),
  city: z.string().min(1, "City is required"),
  state: z.string().min(1, "State is required"),
  zip: z.string().min(5, "ZIP code is required"),
  bankName: z.string().min(1, "Bank name is required"),
  bankAddress: z.string().optional(),
  routingNumber: z
    .string()
    .regex(/^\d{9}$/, "Routing number must be exactly 9 digits")
    .refine((r) => validateRoutingNumber(r), "Invalid routing number (ABA checksum failed)"),
  accountNumber: z
    .string()
    .min(4, "Account number must be at least 4 digits")
    .max(17, "Account number must be at most 17 digits")
    .regex(/^\d+$/, "Account number must contain only digits"),
  startingCheckNumber: z.coerce.number().min(1).max(99999),
  checkType: z.enum(["personal", "business", "cashier"]),
  memoDefault: z.string().max(40, "Memo is too long").optional(),
  quantity: z.coerce.number().min(1).max(500),
  templateId: z.string(),
});

type CheckFormValues = z.infer<typeof checkSchema>;

export default function CheckBuilder() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const { toast } = useToast();
  const printOptions = usePrintOptions(params.has("edit") ? undefined : params.get("background"));
  const logoInputRef = useRef<HTMLInputElement>(null);
  const sigInputRef = useRef<HTMLInputElement>(null);
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>();
  const [sigDataUrl, setSigDataUrl] = useState<string | undefined>();
  const [routingValid, setRoutingValid] = useState<boolean | null>(null);
  const [customMicrFormat, setCustomMicrFormat] = useState<string | null>(null);

  // Fillable fields for business/cashier's checks
  const [payeeName, setPayeeName] = useState('');
  const [amountNumeric, setAmountNumeric] = useState('');
  const [amountWords, setAmountWords] = useState('');
  const [checkDate, setCheckDate] = useState('');
  const [customFractionalRouting, setCustomFractionalRouting] = useState('');

  // Edit mode detection
  const editId = params.get("edit");
  const isEditing = !!editId;

  const templateParam = params.get("template") ?? "business-3up";

  const form = useForm<CheckFormValues>({
    resolver: zodResolver(checkSchema),
    defaultValues: {
      ...createEmptyCheckData(),
      templateId: templateParam,
      checkType: CHECK_TEMPLATES.find((t) => t.id === templateParam)?.checkType ?? "personal",
    },
  });

  // Load existing order data for editing
  useEffect(() => {
    if (!editId) return;
    const orders = getSavedOrders();
    const order = orders.find(o => o.id === editId);
    if (!order) {
      toast({ title: "Order not found", variant: "destructive" });
      setLocation("/");
      return;
    }
    const data = order.checkData;
    
    // Reset form with saved values
    form.reset({
      accountHolderName: data.accountHolderName,
      address: data.address,
      city: data.city,
      state: data.state,
      zip: data.zip,
      bankName: data.bankName,
      bankAddress: data.bankAddress || "",
      routingNumber: data.routingNumber,
      accountNumber: data.accountNumber,
      startingCheckNumber: data.startingCheckNumber,
      checkType: data.checkType,
      memoDefault: data.memoDefault || "",
      quantity: data.quantity,
      templateId: data.templateId,
    });
    
    // Restore images
    setLogoDataUrl(data.logoDataUrl);
    setSigDataUrl(data.signatureDataUrl);
    
    // Restore print options
    printOptions.setPrintMode(data.printMode || 'blank');
    printOptions.restoreBackground(data.backgroundStyle, data.backgroundColor, data.backgroundImage);
    
    // Restore custom MICR
    setCustomMicrFormat(data.customMicrFormat || null);
    
    // Restore fillable fields
    setPayeeName(data.payeeName || '');
    setAmountNumeric(data.amountNumeric || '');
    setAmountWords(data.amountWords || '');
    setCheckDate(data.date || '');
    setCustomFractionalRouting(data.customFractionalRouting || '');
    
  }, [editId]);

  // Sync template selection with check type
  useEffect(() => {
    const template = CHECK_TEMPLATES.find((t) => t.id === templateParam);
    if (template) {
      form.setValue("templateId", template.id);
      form.setValue("checkType", template.checkType);
    }
  }, [templateParam, form]);

  function handleRoutingChange(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 9);
    form.setValue("routingNumber", digits);
    if (digits.length === 9) {
      setRoutingValid(validateRoutingNumber(digits));
    } else {
      setRoutingValid(null);
    }
  }

  function handleImageUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (url: string) => void
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setter(ev.target?.result as string);
    };
    reader.readAsDataURL(file);
  }

  function reportSaveFailure() {
    toast({ title: "Could not save the order", description: "Check that local order storage is available and try again.", variant: "destructive" });
    return false;
  }

  async function onSubmit(values: CheckFormValues) {
    const checkData: CheckData = {
      ...values,
      id: isEditing && editId ? editId : crypto.randomUUID(),
      createdAt: isEditing ? (getSavedOrders().find(o => o.id === editId)?.checkData.createdAt || new Date().toISOString()) : new Date().toISOString(),
      logoDataUrl,
      signatureDataUrl: sigDataUrl,
      bankAddress: values.bankAddress ?? "",
      memoDefault: values.memoDefault ?? "",
      printMode: printOptions.printMode,
      backgroundColor: printOptions.backgroundColor,
      backgroundStyle: printOptions.backgroundStyle,
      backgroundImage: printOptions.backgroundImage,
      customMicrFormat: customMicrFormat || undefined,
      payeeName: values.checkType === 'personal' ? undefined : payeeName,
      amountNumeric: values.checkType === 'personal' ? undefined : amountNumeric,
      amountWords: values.checkType === 'personal' ? undefined : amountWords,
      date: values.checkType === 'personal' ? undefined : checkDate,
      customFractionalRouting: customFractionalRouting || undefined,
    };

    if (isEditing && editId) {
      if (!await updateOrder(editId, checkData).catch(reportSaveFailure)) return;
      toast({ title: "Check updated!", description: "Your changes have been saved." });
    } else {
      if (!await saveOrder(checkData, "draft").catch(reportSaveFailure)) return;
      toast({ title: "Check order saved!", description: "You can now preview and generate the PDF." });
    }
    setLocation("/preview/latest");
  }

  const selectedTemplate = CHECK_TEMPLATES.find((t) => t.id === form.watch("templateId"));

  return (
    <div className="workspace-page">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" size="icon" onClick={() => setLocation("/")} data-testid="button-back">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-builder-title">
            {isEditing ? "Edit Check" : "Check Builder"}
          </h1>
          <p className="text-muted-foreground text-sm">
            {isEditing ? "Modify your saved check details" : "Fill in your account and bank details"}
          </p>
        </div>
      </div>

      {/* Template selector */}
      <Card className="mb-5 border-primary/20 bg-primary/5">
        <CardContent className="py-4 px-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">Template: {selectedTemplate?.name ?? "None selected"}</p>
              <p className="text-xs text-muted-foreground">{selectedTemplate?.description}</p>
            </div>
            <Button
  variant="outline"
  size="sm"
  onClick={() => setLocation("/templates")}
  data-testid="button-change-template"
  disabled={isEditing}   // ← lock when editing
>
  Change
</Button>
{isEditing && (
  <p className="text-xs text-amber-600 mt-1">
    Template cannot be changed when editing.
  </p>
)}
          </div>
        </CardContent>
      </Card>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="workspace-builder">
          {/* Account holder information */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Account Holder</CardTitle>
              <CardDescription>Name and address printed on the check</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField
                control={form.control}
                name="accountHolderName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Business / Account Holder Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Acme Corp." {...field} data-testid="input-account-holder-name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="address"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Street Address</FormLabel>
                    <FormControl>
                      <Input placeholder="123 Main St" {...field} data-testid="input-address" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-3 gap-3">
                <FormField
                  control={form.control}
                  name="city"
                  render={({ field }) => (
                    <FormItem className="col-span-1">
                      <FormLabel>City</FormLabel>
                      <FormControl>
                        <Input placeholder="New York" {...field} data-testid="input-city" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="state"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>State</FormLabel>
                      <FormControl>
                        <Input placeholder="NY" maxLength={2} {...field} data-testid="input-state" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="zip"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>ZIP</FormLabel>
                      <FormControl>
                        <Input placeholder="10001" maxLength={10} {...field} data-testid="input-zip" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          {/* Bank information */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Bank Information</CardTitle>
              <CardDescription>Required for MICR line generation</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField
                control={form.control}
                name="bankName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bank Name</FormLabel>
                    <FormControl>
                      <Input placeholder="First National Bank" {...field} data-testid="input-bank-name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="bankAddress"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bank Address (optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="456 Bank Ave, New York, NY 10002" {...field} data-testid="input-bank-address" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="routingNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-1.5">
                        Routing Number
                        {routingValid === true && <CheckCircle className="w-3.5 h-3.5 text-green-600" />}
                        {routingValid === false && <AlertTriangle className="w-3.5 h-3.5 text-destructive" />}
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="9 digits"
                          maxLength={9}
                          {...field}
                          onChange={(e) => handleRoutingChange(e.target.value)}
                          data-testid="input-routing-number"
                        />
                      </FormControl>
                      <FormDescription className="text-xs">
                        ABA routing number — must pass checksum validation
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="accountNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Account Number</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="4–17 digits"
                          maxLength={17}
                          {...field}
                          onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ""))}
                          data-testid="input-account-number"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          {/* Check settings */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Check Settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
  control={form.control}
  name="checkType"
  render={({ field }) => (
    <FormItem>
      <FormLabel>Check Type</FormLabel>
      <Select
        onValueChange={field.onChange}
        value={field.value}
        disabled={isEditing}   // ← lock when editing
      >
        <FormControl>
          <SelectTrigger data-testid="select-check-type">
            <SelectValue placeholder="Select type" />
          </SelectTrigger>
        </FormControl>
        <SelectContent>
          <SelectItem value="business">Business</SelectItem>
          <SelectItem value="cashier">Cashier's Check</SelectItem>
          <SelectItem value="personal">Personal</SelectItem>
        </SelectContent>
      </Select>
      {isEditing && (
        <FormDescription className="text-xs text-amber-600">
          Check type cannot be changed when editing.
        </FormDescription>
      )}
      <FormMessage />
    </FormItem>
  )}
/>
                <FormField
                  control={form.control}
                  name="startingCheckNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Starting Check Number</FormLabel>
                      <FormControl>
                        <Input type="number" min={1} max={99999} {...field} data-testid="input-starting-check-number" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="quantity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Quantity</FormLabel>
                    <FormControl>
                      <Input type="number" min={1} max={500} {...field} data-testid="input-quantity" />
                    </FormControl>
                    <FormDescription>Number of checks to generate (auto-increments check numbers)</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="memoDefault"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Default Memo (optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Invoice #1234" {...field} data-testid="input-memo" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          {/* Logo & Signature */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Logo & Signature</CardTitle>
              <CardDescription>Optional — uploaded images are stored locally only</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                {/* Logo upload */}
                <div>
                  <Label className="mb-2 block">Company Logo</Label>
                  <div
                    className="border-2 border-dashed rounded-lg p-4 cursor-pointer hover:border-primary/50 transition-colors text-center"
                    onClick={() => logoInputRef.current?.click()}
                    data-testid="upload-logo"
                  >
                    {logoDataUrl ? (
                      <img src={logoDataUrl} alt="Logo" className="max-h-16 max-w-full mx-auto object-contain" />
                    ) : (
                      <>
                        <Upload className="w-6 h-6 mx-auto mb-2 text-muted-foreground" />
                        <p className="text-xs text-muted-foreground">Click to upload PNG/JPG</p>
                      </>
                    )}
                  </div>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/jpg"
                    className="hidden"
                    onChange={(e) => handleImageUpload(e, setLogoDataUrl)}
                    data-testid="input-logo-file"
                  />
                  {logoDataUrl && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-1 h-7 text-xs text-destructive"
                      onClick={() => setLogoDataUrl(undefined)}
                      type="button"
                    >
                      Remove
                    </Button>
                  )}
                </div>

                {/* Signature upload */}
                <div>
                  <Label className="mb-2 block">Signature</Label>
                  <div
                    className="border-2 border-dashed rounded-lg p-4 cursor-pointer hover:border-primary/50 transition-colors text-center"
                    onClick={() => sigInputRef.current?.click()}
                    data-testid="upload-signature"
                  >
                    {sigDataUrl ? (
                      <img src={sigDataUrl} alt="Signature" className="max-h-16 max-w-full mx-auto object-contain" />
                    ) : (
                      <>
                        <Upload className="w-6 h-6 mx-auto mb-2 text-muted-foreground" />
                        <p className="text-xs text-muted-foreground">Click to upload PNG/JPG</p>
                      </>
                    )}
                  </div>
                  <input
                    ref={sigInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/jpg"
                    className="hidden"
                    onChange={(e) => handleImageUpload(e, setSigDataUrl)}
                    data-testid="input-signature-file"
                  />
                  {sigDataUrl && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-1 h-7 text-xs text-destructive"
                      onClick={() => setSigDataUrl(undefined)}
                      type="button"
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* MICR Editor */}
          <SimpleMicrEditor
            routingNumber={form.watch('routingNumber')}
            accountNumber={form.watch('accountNumber')}
            checkNumber={form.watch('startingCheckNumber')}
            checkType={form.watch('checkType')}
            onCustomFormatChange={setCustomMicrFormat}
          />

          {/* Fillable Fields (only for business/cashier's) */}
          <FillableFieldsEditor
            checkType={form.watch('checkType')}
            payeeName={payeeName}
            setPayeeName={setPayeeName}
            amountNumeric={amountNumeric}
            setAmountNumeric={setAmountNumeric}
            amountWords={amountWords}
            setAmountWords={setAmountWords}
            date={checkDate}
            setDate={setCheckDate}
            customFractionalRouting={customFractionalRouting}
            setCustomFractionalRouting={setCustomFractionalRouting}
          />

          {/* Print Options */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Print Options</CardTitle>
              <CardDescription>Choose how your check will be printed</CardDescription>
            </CardHeader>
            <CardContent>
              <PrintModeSelector {...printOptions} />
            </CardContent>
          </Card>

          {/* Security notice */}
          <Card className="border-blue-200 bg-blue-50/50">
            <CardContent className="py-3 px-4">
              <div className="flex gap-2">
                <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <p className="text-xs text-blue-700">
                  Security features are automatically applied: watermark background, microprint border, and chemical wash warning text.
                </p>
              </div>
            </CardContent>
          </Card>

          <div className="flex gap-3">
            <Button type="submit" size="lg" className="flex-1" data-testid="button-save-and-preview">
              <Eye className="w-4 h-4 mr-2" />
              {isEditing ? "Save Changes" : "Save & Preview"}
            </Button>
            <Button type="button" variant="outline" size="lg" onClick={() => setLocation("/")} data-testid="button-cancel">
              Cancel
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}