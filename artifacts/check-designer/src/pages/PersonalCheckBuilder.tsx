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
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createEmptyCheckData, saveOrder, type CheckData, getSavedOrders, updateOrder } from "@/lib/checkTypes";
import { validateRoutingNumber } from "@/lib/micrGenerator";
import { useToast } from "@/hooks/use-toast";
import { SimpleMicrEditor } from '@/components/SimpleMicrEditor';

// Schema for personal check — only the fields that belong to this form
const personalCheckSchema = z.object({
  accountHolderName: z.string().min(1, "Name is required"),
  address: z.string().min(1, "Address is required"),
  city: z.string().min(1, "City is required"),
  state: z.string().min(1, "State is required"),
  zip: z.string().min(5, "ZIP code is required"),
  bankName: z.string().optional(),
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
  checksPerPage: z.enum(["1-top", "2-top-middle", "3-per-page", "1-middle"]),
  customFractionalRouting: z.string().optional(),
});

type PersonalCheckFormValues = z.infer<typeof personalCheckSchema>;

export default function PersonalCheckBuilder({ workflow }: { workflow?: OrderWorkflow } = {}) {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const { toast } = useToast();
  const requestedBackground = workflow ? workflow.background : params.has("edit") ? undefined : params.get("background");
  const printOptions = usePrintOptions(requestedBackground);
  const bankLogoInputRef = useRef<HTMLInputElement>(null);
  const [bankLogoDataUrl, setBankLogoDataUrl] = useState<string | undefined>();
  const [routingValid, setRoutingValid] = useState<boolean | null>(null);
  const [customMicrFormat, setCustomMicrFormat] = useState<string | null>(null);

  const editId = workflow ? null : params.get("edit");
  const savedId = editId ?? workflow?.savedId;
  const isEditing = !!editId;
  const template = resolveTemplate(editId ? getSavedOrders().find(order => order.id === editId)?.checkData.templateId : workflow?.templateId ?? params.get("template"), "personal");
  const previousBackground = useRef(workflow?.background);
  useEffect(() => {
    if (!workflow?.background || previousBackground.current === workflow.background) return;
    previousBackground.current = workflow.background;
    printOptions.selectBackground(workflow.background);
    printOptions.setPrintMode("background");
  }, [workflow?.background]);
  const goBack = workflow?.onBack ?? (() => setLocation("/templates"));

  const form = useForm<PersonalCheckFormValues>({
    resolver: zodResolver(personalCheckSchema),
    defaultValues: {
      accountHolderName: "",
      address: "",
      city: "",
      state: "",
      zip: "",
      bankName: "",
      bankAddress: "",
      routingNumber: "",
      accountNumber: "",
      startingCheckNumber: 1001,
      checksPerPage: "3-per-page",
      customFractionalRouting: "",
    },
  });

  // Load existing order data for editing
  useEffect(() => {
    if (!editId) return;
    const orders = getSavedOrders();
    const order = orders.find(o => o.id === editId);
    if (!order) {
      toast({ title: "Order not found", variant: "destructive" });
      setLocation("/templates");
      return;
    }
    const data = order.checkData as any; // tolerate extra properties
    if (data.checkType !== "personal") {
      toast({ title: "This order is not a personal check", variant: "destructive" });
      setLocation("/templates");
      return;
    }
    
    form.reset({
      accountHolderName: data.accountHolderName,
      address: data.address,
      city: data.city,
      state: data.state,
      zip: data.zip,
      bankName: data.bankName || "",
      bankAddress: data.bankAddress || "",
      routingNumber: data.routingNumber,
      accountNumber: data.accountNumber,
      startingCheckNumber: data.startingCheckNumber,
      checksPerPage: data.checksPerPage || "3-per-page",
      customFractionalRouting: data.customFractionalRouting || "",
    });
    
    setBankLogoDataUrl(data.bankLogoDataUrl);
    printOptions.setPrintMode(data.printMode || 'blank');
    printOptions.restoreBackground(data.backgroundStyle, data.backgroundColor, data.backgroundImage);
    setCustomMicrFormat(data.customMicrFormat || null);
    
  }, [editId]);

  function handleRoutingChange(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 9);
    form.setValue("routingNumber", digits);
    if (digits.length === 9) {
      setRoutingValid(validateRoutingNumber(digits));
    } else {
      setRoutingValid(null);
    }
  }

  function handleBankLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setBankLogoDataUrl(ev.target?.result as string);
    };
    reader.readAsDataURL(file);
  }

  function reportSaveFailure() {
    toast({ title: "Could not save the order", description: "Check that local order storage is available and try again.", variant: "destructive" });
    return false;
  }

  async function onSubmit(values: PersonalCheckFormValues) {
    const checkData: CheckData = {
      // Use a base from createEmptyCheckData to get the `id` and other defaults,
      // but we'll override everything we need.
      ...createEmptyCheckData(),
      // Override with form values
      accountHolderName: values.accountHolderName,
      address: values.address,
      city: values.city,
      state: values.state,
      zip: values.zip,
      bankName: values.bankName || "",
      bankAddress: values.bankAddress || "",
      routingNumber: values.routingNumber,
      accountNumber: values.accountNumber,
      startingCheckNumber: values.startingCheckNumber,
      // Personal check fixed fields
      checkType: "personal",
      templateId: template.id,
      memoDefault: undefined, // handwritten
      quantity: values.checksPerPage === "3-per-page" ? 3 : values.checksPerPage === "2-top-middle" ? 2 : 1,
      // Print options
      printMode: printOptions.printMode,
      backgroundColor: printOptions.backgroundColor,
      backgroundStyle: printOptions.backgroundStyle,
      backgroundImage: printOptions.backgroundImage,
      // MICR
      customMicrFormat: customMicrFormat || undefined,
      // Fillable fields are always empty for personal
      payeeName: undefined,
      amountNumeric: undefined,
      amountWords: undefined,
      date: undefined,
      // Custom extras
      customFractionalRouting: values.customFractionalRouting || undefined,
      bankLogoDataUrl: bankLogoDataUrl,
      checksPerPage: values.checksPerPage,
      // Preserve existing id/createdAt when editing
      id: savedId ?? crypto.randomUUID(),
      createdAt: savedId
        ? (getSavedOrders().find(o => o.id === savedId)?.checkData.createdAt || new Date().toISOString())
        : new Date().toISOString(),
    };

    if (savedId) {
      if (!await updateOrder(savedId, checkData).catch(reportSaveFailure)) return;
      toast({ title: "Check updated!", description: "Your changes have been saved." });
    } else {
      if (!await saveOrder(checkData, "draft").catch(reportSaveFailure)) return;
      toast({ title: "Check order saved!", description: "You can now preview and generate the PDF." });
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
        <Button variant="ghost" size="icon" aria-label={workflow ? "Back to designs" : "Back to templates"} onClick={goBack} data-testid="button-back">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-builder-title">
            {isEditing ? "Edit Personal Check" : "Personal Check Builder"}
          </h1>
          <p className="text-muted-foreground text-sm">{template.name} ·
            Designed for handwritten checks
          </p>
        </div>
      </div>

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
                    <FormLabel>Account Holder Name</FormLabel>
                    <FormControl>
                      <Input placeholder="John Doe" {...field} data-testid="input-account-holder-name" />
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
                    <FormLabel>Bank Name (optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="First National Bank" {...field} data-testid="input-bank-name" />
                    </FormControl>
                    <FormDescription className="text-xs">
                      Can be replaced by a bank logo below
                    </FormDescription>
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
              {/* Bank logo upload */}
              <div>
                <Label className="mb-2 block">Bank Logo (optional)</Label>
                <div
                  className="border-2 border-dashed rounded-lg p-4 cursor-pointer hover:border-primary/50 transition-colors text-center"
                  onClick={() => bankLogoInputRef.current?.click()}
                >
                  {bankLogoDataUrl ? (
                    <img src={bankLogoDataUrl} alt="Bank Logo" className="max-h-16 max-w-full mx-auto object-contain" />
                  ) : (
                    <>
                      <Upload className="w-6 h-6 mx-auto mb-2 text-muted-foreground" />
                      <p className="text-xs text-muted-foreground">Click to upload bank logo</p>
                    </>
                  )}
                </div>
                <input
                  ref={bankLogoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg"
                  className="hidden"
                  onChange={handleBankLogoUpload}
                />
                {bankLogoDataUrl && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-1 h-7 text-xs text-destructive"
                    onClick={() => setBankLogoDataUrl(undefined)}
                    type="button"
                  >
                    Remove
                  </Button>
                )}
              </div>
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
              <FormField
                control={form.control}
                name="customFractionalRouting"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fractional Routing Number (optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. 12-34/5678" {...field} data-testid="input-fractional-routing" />
                    </FormControl>
                    <FormDescription className="text-xs">
                      Overrides the auto-generated ABA fraction shown under the check number
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          {/* Check settings */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Check Settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                {/* Check type locked */}
                <div>
                  <Label>Check Type</Label>
                  <Select value="personal" disabled>
                    <SelectTrigger>
                      <SelectValue>Personal Check</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="personal">Personal Check</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">
                    Check type cannot be changed for personal checks.
                  </p>
                </div>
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
                name="checksPerPage"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Checks Per Page</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-checks-per-page">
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
                    <FormDescription>
                      Determines how checks are positioned on the page.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          {/* MICR Editor */}
          <SimpleMicrEditor
            routingNumber={form.watch('routingNumber')}
            accountNumber={form.watch('accountNumber')}
            checkNumber={form.watch('startingCheckNumber')}
            checkType="personal"
            onCustomFormatChange={setCustomMicrFormat}
          />

          {/* Check Details (not fillable) */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Check Details</CardTitle>
              <CardDescription>Personal checks are designed to be filled by hand</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                No fillable fields are shown. The check will print blank for handwriting.
              </p>
            </CardContent>
          </Card>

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
                  Security features are automatically applied: microprint border and chemical wash warning text.
                </p>
              </div>
            </CardContent>
          </Card>

          <div className="flex gap-3">
            <Button type="submit" size="lg" className="flex-1" data-testid="button-save-and-preview">
              <Eye className="w-4 h-4 mr-2" />
              {isEditing ? "Save Changes" : "Save & Preview"}
            </Button>
            <Button type="button" variant="outline" size="lg" onClick={goBack} data-testid="button-cancel">
              {workflow ? "Change design" : "Cancel"}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}