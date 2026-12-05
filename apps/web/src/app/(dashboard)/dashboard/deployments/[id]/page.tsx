import { LiveDeploymentMonitor } from '@/components/deployments/live-deployment-monitor';

export default function DashboardDeploymentDetailPage({ params }: { params: { id: string } }) {
  return <LiveDeploymentMonitor deploymentId={params.id} />;
}
