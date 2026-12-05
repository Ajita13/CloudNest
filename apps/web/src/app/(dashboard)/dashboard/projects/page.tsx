import { Suspense } from 'react';
import { ProjectsClient } from '@/components/projects/projects-client';
import { PageSkeleton } from '@/components/shared/page-skeleton';

export default function DashboardProjectsPage() {
  return (
    <Suspense fallback={<PageSkeleton cards={6} label="Loading projects" />}>
      <ProjectsClient />
    </Suspense>
  );
}
