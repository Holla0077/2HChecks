import { applicationServices } from "@/platform/services";
import { useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Trash2, Download, Shield, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { getSavedOrders } from "@/lib/checkTypes";
import { clearOrders } from "@/lib/orderClient";
import { useToast } from "@/hooks/use-toast";

export default function Settings() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [orderCount, setOrderCount] = useState(getSavedOrders().length);

  async function handleClearAll() {
    try {
      if (!await clearOrders()) return;
      setOrderCount(0);
      toast({ title: "All orders cleared" });
    } catch {
      toast({ title: "Could not clear order history", variant: "destructive" });
    }
  }

  async function handleExportData() {
    try {
      if ((await applicationServices().backup?.())) toast({ title: "Encrypted backup saved" });
    } catch {
      toast({ title: "Could not save the encrypted backup", variant: "destructive" });
    }
  }

  return (
    <div className="workspace-page workspace-settings">
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" size="icon" onClick={() => setLocation("/")} data-testid="button-back">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <h1 className="text-2xl font-bold" data-testid="text-settings-title">Settings</h1>
      </div>

      <div className="space-y-5">
        {/* Storage info */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Local Storage</CardTitle>
            <CardDescription>{applicationServices().backup ? "Orders are encrypted and stored in your Windows profile." : "Orders are kept in memory for this browser session."}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Saved orders</span>
              <span className="font-medium" data-testid="text-order-count">{orderCount}</span>
            </div>
            <Separator />
            <div className="flex gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportData}
                disabled={!applicationServices().backup}
                data-testid="button-export-data"
              >
                <Download className="w-4 h-4 mr-2" />
                Save Encrypted Backup
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleClearAll}
                disabled={orderCount === 0}
                data-testid="button-clear-all"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Clear All Orders
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Security features */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Shield className="w-4 h-4" />
              Security Features
            </CardTitle>
            <CardDescription>Automatically applied to every generated check</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {[
                ["Watermark Background", "Subtle cross-hatch pattern embedded in check background"],
                ["VOID Pantograph", "Hidden VOID text reveals when photocopied"],
                ["Microprint Border", "Security text printed at 3.5pt — illegible when copied"],
                ["Chemical Wash Warning", "Red warning text at check bottom"],
                ["MICR E-13B Line", "Machine-readable routing, account, and check numbers"],
                ["Sequential Numbering", "Auto-incremented check numbers from starting value"],
              ].map(([name, desc]) => (
                <li key={name} className="flex gap-2">
                  <span className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                  <div>
                    <span className="font-medium">{name}</span>
                    <span className="text-muted-foreground"> — {desc}</span>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* Print settings */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Printer className="w-4 h-4" />
              Print Guidelines
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <p>For best results when printing generated PDFs:</p>
            <ul className="space-y-1 list-disc list-inside">
              <li>Use 24 lb. or heavier check paper stock</li>
              <li>Print at 300–600 DPI for sharp MICR lines</li>
              <li>Disable "fit to page" — print at actual size</li>
              <li>Use a laser printer for MICR-compatible toner</li>
              <li>For MICR compliance, use MICR toner or ink</li>
              <li>Ensure margins are set to "None" or minimum</li>
            </ul>
          </CardContent>
        </Card>

        {/* About */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">About</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-1">
            <img className="brand-lockup brand-lockup-color mb-2" src={import.meta.env.BASE_URL + "brand/cheqbuk-brand-suite.png"} alt="CHEQBUK Check Design and Printing Software" />
            <p>Offline-capable application for designing and printing bank-compliant checks.</p>
            <p className="mt-2">All data stored locally — no server required.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
