'use client';

import { useState } from 'react';
import { Rocket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/modal';
import { useToast } from '@/hooks/use-toast';
import type { EnrichedDeployment } from '@/lib/firebase/deployments';

interface DeployTriggerModalProps {
  projectId: string;
  projectName: string;
  projectSlug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeployed: (deployment: EnrichedDeployment) => void;
}

export function DeployTriggerModal({
  projectId,
  projectName,
  projectSlug,
  open,
  onOpenChange,
  onDeployed,
}: DeployTriggerModalProps) {
  const toast = useToast();
  const [commitMessage, setCommitMessage] = useState('');
  const [deploying, setDeploying] = useState(false);

  const handleDeploy = async (event: React.FormEvent) => {
    event.preventDefault();
    setDeploying(true);
    try {
      const response = await fetch('/api/deploy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          commitMessage: commitMessage.trim() || undefined,
        }),
      });
      const data = (await response.json()) as {
        deployment?: EnrichedDeployment;
        error?: string;
      };
      if (!response.ok || !data.deployment) {
        throw new Error(data.error ?? 'Failed to start deployment.');
      }

      if (data.deployment.status === 'failed') {
        toast.error(data.deployment.errorMessage ?? 'Deployment failed. Inspect logs.');
      } else {
        toast.success(`Deployment v${data.deployment.version} triggered!`);
      }

      setCommitMessage('');
      onOpenChange(false);
      onDeployed(data.deployment);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to deploy project.');
    } finally {
      setDeploying(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-w-md">
        <ModalHeader>
          <ModalTitle>Deploy &ldquo;{projectName}&rdquo;</ModalTitle>
          <ModalDescription>
            Snapshots and optimizes your project files into{' '}
            <code>sites/{projectSlug}/v&lt;n&gt;/</code> and updates <code>/s/{projectSlug}</code>.
          </ModalDescription>
        </ModalHeader>

        <form onSubmit={(e) => void handleDeploy(e)} className="space-y-4">
          <Input
            label="Release / Commit Message (optional)"
            placeholder="Updated landing hero and SEO tags"
            value={commitMessage}
            onChange={(e) => setCommitMessage(e.target.value)}
            autoFocus
          />

          <ModalFooter>
            <ModalClose asChild>
              <Button type="button" variant="ghost" disabled={deploying}>
                Cancel
              </Button>
            </ModalClose>
            <Button type="submit" variant="gradient" loading={deploying}>
              <Rocket className="h-4 w-4" aria-hidden="true" />
              Deploy Now
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
