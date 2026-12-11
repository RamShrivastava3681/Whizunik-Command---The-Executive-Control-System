import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import api from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Factory,
  PackagePlus,
  Truck,
  RouteIcon,
  Settings,
  RefreshCw,
  ClipboardList,
} from "lucide-react";
import { PageHeader } from "@/components/ledger-ui";

export const Route = createFileRoute("/app/manufacturing")({
  component: ManufacturingPage,
});

export function ManufacturingPage() {
  const { data: workOrders = [] } = useQuery({
    queryKey: ["workOrders"],
    queryFn: () => api.get<any[]>("/work-orders"),
  });

  const released = workOrders.filter((w: any) => w.status === "released").length;
  const inProduction = workOrders.filter((w: any) => w.status === "in_production").length;
  const completed = workOrders.filter((w: any) => w.status === "completed").length;

  return (
    <div className="space-y-4 p-4">
      <PageHeader
        title="Manufacturing"
        description="Bill of materials → work orders → material issue/receipt → MRP"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Work Orders</CardTitle>
            <div className="flex items-center justify-end text-xs text-muted-foreground">
              {workOrders.length} total
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{workOrders.length}</div>
            <div className="flex gap-3 text-xs text-muted-foreground mt-2">
              <span>
                Released: <span className="font-medium">{released}</span>
              </span>
              <span>
                In production: <span className="font-medium">{inProduction}</span>
              </span>
              <span>
                Completed: <span className="font-medium">{completed}</span>
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Quick actions</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2">
            <Button asChild variant="outline" className="w-full justify-start text-left">
              <Link to="/app/boms">
                <Factory size={16} className="mr-2" /> Bill of Materials
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start text-left">
              <Link to="/app/work-centers">
                <Settings size={16} className="mr-2" /> Work Centers
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start text-left">
              <Link to="/app/routings">
                <RouteIcon size={16} className="mr-2" /> Routings
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start text-left">
              <Link to="/app/work-orders">
                <ClipboardList size={16} className="mr-2" /> Work Orders
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start text-left">
              <Link to="/app/material-issues">
                <PackagePlus size={16} className="mr-2" /> Material Issues
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start text-left">
              <Link to="/app/production-receipts">
                <Truck size={16} className="mr-2" /> Production Receipts
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start text-left">
              <Link to="/app/mrp-plan">
                <RefreshCw size={16} className="mr-2" /> MRP Plan
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
