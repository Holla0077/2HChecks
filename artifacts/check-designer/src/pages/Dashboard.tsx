import { applicationServices } from "@/platform/services";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { PlusSquare, FileText, ClipboardList, ChevronRight, Printer, Archive, PencilLine, Trash2, Download, Eye } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getSavedOrders, deleteOrder, type SavedOrder } from "@/lib/checkTypes";
import { useToast } from "@/hooks/use-toast";
import { Pencil } from "lucide-react";

export default function Dashboard({ ordersOnly = false, canProcess = true }: { ordersOnly?: boolean; canProcess?: boolean } = {}) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [savedOrders, setOrders] = useState<SavedOrder[]>(() => canProcess ? getSavedOrders() : []);

  const orders = canProcess ? savedOrders : [];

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

  async function handleDelete(orderId: string) {
    try {
      await deleteOrder(orderId);
      refreshOrders();
      toast({ title: "Order deleted" });
    } catch {
      toast({ title: "Could not delete the order", variant: "destructive" });
    }
  }

  const statusColors: Record<SavedOrder["status"], string> = {
    draft: "bg-yellow-100 text-yellow-800 border-yellow-200",
    printed: "bg-green-100 text-green-800 border-green-200",
    exported: "bg-blue-100 text-blue-800 border-blue-200",
  };

  return (
    <div className="workspace-page cheq-dashboard">
      <header className="workspace-page-header cheq-dashboard-heading">
        <h1 data-testid="text-dashboard-title">{ordersOnly ? "Orders" : "Dashboard"}</h1>
        <p>{ordersOnly ? "Review your saved check orders." : "Manage your checks, templates, and recent orders."}</p>
      </header>
      {!ordersOnly && <div className="cheq-dashboard-actions">
        <Button onClick={() => setLocation("/new-check")} data-testid="button-new-check"><PlusSquare /> New Check Order</Button>
        <Button variant="outline" onClick={() => setLocation("/templates")} data-testid="button-browse-templates"><FileText /> Browse Templates</Button>
      </div>}

      {/* Stats */}
      {!ordersOnly && <div className="dashboard-stats">
        {[
          { label: "Total Orders", Icon: ClipboardList, value: orders.length },
          { label: "Drafts", Icon: PencilLine, value: orders.filter(o => o.status === "draft").length },
          { label: "Printed", Icon: Printer, value: orders.filter(o => o.status === "printed").length },
          { label: "Exported", Icon: Archive, value: orders.filter(o => o.status === "exported").length },
        ].map(stat => (
          <Card key={stat.label} className="dashboard-stat">
            <CardContent className="p-0">
              <span className="stat-icon"><stat.Icon className="size-4" /></span>
              <div className="text-2xl font-semibold tracking-tight tabular-nums" data-testid={`text-stat-${stat.label.toLowerCase().replace(/\s+/g, "-")}`}>{stat.value}</div>
              <div className="text-xs text-muted-foreground mt-1">{stat.label}</div>
            </CardContent>
          </Card>
        ))}
      </div>}

      {/* Recent orders */}
      <Card className="cheq-order-panel">
        <CardHeader className="cheq-order-header">
          <CardTitle><ClipboardList /> {ordersOnly ? "All Orders" : "Recent Orders"}</CardTitle>
          {!ordersOnly && <Link href="/orders">View All Orders <ChevronRight size={18} /></Link>}
        </CardHeader>
        <CardDescription className="cheq-order-description">Your saved check orders.</CardDescription>
        <CardContent>
          {orders.length === 0 ? (
            <div className="dashboard-empty">
              <FileText className="cheq-empty-icon mx-auto mb-2" />
              <p className="font-medium">No orders yet</p>
              <p className="text-sm mt-1">Create your first check order to get started</p>
              <Button className="mt-4" onClick={() => setLocation("/new-check")} data-testid="button-create-first-order">
                Create Order
              </Button>
            </div>
          ) : (
            <div className="divide-y rounded-lg border">
              {(ordersOnly ? orders : orders.slice(0, 5)).map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 hover:bg-accent/30 transition-colors"
                  data-testid={`card-order-${order.id}`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium text-sm truncate">{order.checkData.checkType === "cashier" ? "Cashier’s check" : order.checkData.checkType === "business" ? "Business check" : "Personal check"}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${statusColors[order.status]}`}>
                        {order.status}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Account ••••{order.checkData.accountNumber.length > 4 ? order.checkData.accountNumber.slice(-4) : ""} · {order.checkData.quantity} check{order.checkData.quantity > 1 ? "s" : ""}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(order.orderDate).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5">
                    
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
                      aria-label="Preview order" data-testid={`button-preview-order-${order.id}`}
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={!applicationServices().output}
                      onClick={() => setLocation("/preview/" + order.id)}
                      aria-label="Open PDF export" data-testid={`button-download-order-${order.id}`}
                    >
                      <Download className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(order.id)}
                      aria-label="Delete order" data-testid={`button-delete-order-${order.id}`}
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
