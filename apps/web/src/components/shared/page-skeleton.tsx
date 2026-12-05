import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';

interface PageSkeletonProps {
  cards?: number;
  label?: string;
}

/** Reusable skeleton layout for loading dashboards, grids, and resource views. */
export function PageSkeleton({ cards = 3, label = 'Loading content' }: PageSkeletonProps) {
  return (
    <div role="status" aria-label={label} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-10 w-36" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: cards }).map((_, index) => (
          <Card key={index} className="space-y-4 p-6">
            <div className="flex items-center justify-between">
              <Skeleton className="h-10 w-10 rounded-xl" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-full" />
            </div>
            <Skeleton className="h-9 w-full" />
          </Card>
        ))}
      </div>
    </div>
  );
}
