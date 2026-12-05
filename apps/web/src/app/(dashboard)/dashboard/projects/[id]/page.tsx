import { Suspense } from 'react';
import { ProjectDetailClient } from '@/components/projects/project-detail-client';
import { PageSkeleton } from '@/components/shared/page-skeleton';

export default function DashboardProjectDetailPage({ params }: { params: { id: string } }) {
  return (
    <Suspense fallback={<PageSkeleton cards={3} label="Loading project workspace" />}>
      <ProjectDetailClient projectId={params.id} />
    </Suspense>
  );
}
