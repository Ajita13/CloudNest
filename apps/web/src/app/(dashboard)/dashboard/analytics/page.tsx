import { BarChart3 } from 'lucide-react';
import { AnalyticsView } from '@/components/analytics/analytics-view';

export default function DashboardAnalyticsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#E5142B]/25 bg-[#E5142B]/10 text-[#E5142B]">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Analytics</h1>
            <p className="text-sm text-muted-foreground">
              Privacy-first visitor metrics, live traffic, countries, devices, and referrers.
            </p>
          </div>
        </div>
      </div>

      <AnalyticsView />
    </div>
  );
}
