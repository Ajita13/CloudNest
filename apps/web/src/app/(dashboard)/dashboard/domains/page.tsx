import { DomainsManager } from '@/components/domains/domains-manager';

export default function DashboardDomainsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Domains</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage <code>&lt;slug&gt;.cloudnest.app</code> subdomains, custom domains, DNS
          verification, and free SSL certificates.
        </p>
      </div>

      <DomainsManager />
    </div>
  );
}
