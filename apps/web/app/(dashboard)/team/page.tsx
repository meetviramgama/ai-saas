import { Users } from "lucide-react";

export default function TeamPage() {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-6 py-4 border-b bg-background">
        <div>
          <h1 className="text-2xl font-bold">Team</h1>
          <p className="text-sm text-muted-foreground">
            Manage team members and roles
          </p>
        </div>
      </div>
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-3">
          <Users className="h-10 w-10 text-muted-foreground mx-auto" />
          <h2 className="text-lg font-semibold">Team management coming soon</h2>
          <p className="text-sm text-muted-foreground">
            Multi-tenant team workspaces are not enabled in this deployment
            (ENABLE_MULTI_TENANT=false). Enable it in{" "}
            <code className="text-xs bg-muted px-1 py-0.5 rounded">.env</code> to
            manage members and roles here.
          </p>
        </div>
      </div>
    </div>
  );
}
