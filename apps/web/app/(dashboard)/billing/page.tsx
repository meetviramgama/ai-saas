import { CreditCard } from "lucide-react";

export default function BillingPage() {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-6 py-4 border-b bg-background">
        <div>
          <h1 className="text-2xl font-bold">Billing</h1>
          <p className="text-sm text-muted-foreground">
            Manage your subscription and invoices
          </p>
        </div>
      </div>
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-3">
          <CreditCard className="h-10 w-10 text-muted-foreground mx-auto" />
          <h2 className="text-lg font-semibold">Billing not configured</h2>
          <p className="text-sm text-muted-foreground">
            Stripe billing is disabled in this deployment (ENABLE_BILLING=false).
            Set your Stripe keys in <code className="text-xs bg-muted px-1 py-0.5 rounded">.env</code> and
            re-enable billing to manage subscriptions and invoices here.
          </p>
        </div>
      </div>
    </div>
  );
}
