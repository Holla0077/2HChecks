import { useState } from "react";
import { useLocation } from "wouter";
import { PlusCircle, FileText, Clock, Settings, ChevronRight, Trash2, Download, Eye } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CHECK_TEMPLATES, getSavedOrders, deleteOrder, type SavedOrder } from "@/lib/checkTypes";
import { generateCheckPdf, downloadPdf } from "@/lib/pdfGenerator";
import { useToast } from "@/hooks/use-toast";
import { Pencil } from "lucide-react";
import type { CheckData } from "@/lib/checkTypes";

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [orders, setOrders] = useState<SavedOrder[]>(getSavedOrders());
  const [generatingId, setGeneratingId] = useState<string | null>(null);

  const handleEdit = (order: SavedOrder) => {
    const type = order.checkData.checkType;
    if (type === "personal") {
      setLocation(`/builder/personal?edit=${order.id}`);
    } else if (type === "business") {
    setLocation(`/builder/business?edit=${order.id}`);
  } else if (type === "cashier") {
    setLocation(`/builder/cashier?edit=${order.id}`);
  } else {
    setLocation(`/builder?edit=${order.id}`); // fallback
  }
  };

  function refreshOrders() {
    setOrders(getSavedOrders());
  }

  function handleDelete(orderId: string) {
    deleteOrder(orderId);
    refreshOrders();
    toast({ title: "Order deleted" });
  }

  async function handleDownload(order: SavedOrder) {
    setGeneratingId(order.id);
    try {
      const bytes = await generateCheckPdf(
  order.checkData,
  order.checkData.printMode || 'blank',
  order.checkData.backgroundColor || '#E8F4FD'
);
      const filename = `checks_${order.checkData.accountHolderName.replace(/\s+/g, "_")}_${order.checkData.startingCheckNumber}.pdf`;
      downloadPdf(bytes, filename);
      toast({ title: "PDF downloaded successfully" });
    } catch (err) {
      toast({ title: "PDF generation failed", description: String(err), variant: "destructive" });
    } finally {
      setGeneratingId(null);
    }
  }

  const statusColors: Record<SavedOrder["status"], string> = {
    draft: "bg-yellow-100 text-yellow-800 border-yellow-200",
    printed: "bg-green-100 text-green-800 border-green-200",
    exported: "bg-blue-100 text-blue-800 border-blue-200",
  };

  return (
    <div className="flex-1 p-6 max-w-5xl mx-auto w-full">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground" data-testid="text-dashboard-title">Check Designer</h1>
        <p className="text-muted-foreground mt-1">Design, preview, and print bank-compliant checks</p>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <Button
  size="lg"
  className="h-16 text-base flex gap-3 justify-start px-5"
  onClick={() => setLocation("/templates")}   // ← changed from "/builder"
  data-testid="button-new-check-order"
>
  <PlusCircle className="w-5 h-5 shrink-0" />
  New Check Order
</Button>
        <Button
          variant="outline"
          size="lg"
          className="h-16 text-base flex gap-3 justify-start px-5"
          onClick={() => setLocation("/templates")}
          data-testid="button-view-templates"
        >
          <FileText className="w-5 h-5 shrink-0" />
          Browse Templates
        </Button>
        <Button
          variant="outline"
          size="lg"
          className="h-16 text-base flex gap-3 justify-start px-5"
          onClick={() => setLocation("/settings")}
          data-testid="button-settings"
        >
          <Settings className="w-5 h-5 shrink-0" />
          Settings
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        {[
          { label: "Total Orders", value: orders.length },
          { label: "Drafts", value: orders.filter(o => o.status === "draft").length },
          { label: "Printed", value: orders.filter(o => o.status === "printed").length },
          { label: "Exported", value: orders.filter(o => o.status === "exported").length },
        ].map(stat => (
          <Card key={stat.label} className="text-center py-4">
            <CardContent className="p-0">
              <div className="text-3xl font-bold text-primary" data-testid={`text-stat-${stat.label.toLowerCase().replace(/\s+/g, "-")}`}>{stat.value}</div>
              <div className="text-xs text-muted-foreground mt-1">{stat.label}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Recent orders */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-lg">Recent Orders</CardTitle>
            <CardDescription>Your saved check orders</CardDescription>
          </div>
          <Clock className="w-5 h-5 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          {orders.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">No orders yet</p>
              <p className="text-sm mt-1">Create your first check order to get started</p>
              <Button className="mt-4" onClick={() => setLocation("/builder")} data-testid="button-create-first-order">
                Create Order
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-accent/30 transition-colors"
                  data-testid={`card-order-${order.id}`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium text-sm truncate">{order.checkData.accountHolderName || "Unnamed"}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${statusColors[order.status]}`}>
                        {order.status}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {order.checkData.bankName} · #{order.checkData.startingCheckNumber} · {order.checkData.quantity} check{order.checkData.quantity > 1 ? "s" : ""}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(order.orderDate).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 ml-3">
                    
                   <Button
  variant="ghost"
  size="icon"
  onClick={() => handleEdit(order)}
  title="Edit Check"
>
  <Pencil className="w-4 h-4" />
</Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setLocation(`/preview/${order.id}`)}
                      data-testid={`button-preview-order-${order.id}`}
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={generatingId === order.id}
                      onClick={() => handleDownload(order)}
                      data-testid={`button-download-order-${order.id}`}
                    >
                      <Download className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(order.id)}
                      data-testid={`button-delete-order-${order.id}`}
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
