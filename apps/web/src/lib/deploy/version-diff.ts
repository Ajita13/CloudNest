export interface DeploymentFileEntry {
  path: string;
  sizeBytes: number;
  sha256: string;
}

export type DeploymentFileDiffStatus = 'added' | 'removed' | 'modified' | 'unchanged';

export interface DeploymentFileDiffEntry {
  path: string;
  status: DeploymentFileDiffStatus;
  leftSizeBytes: number | null;
  rightSizeBytes: number | null;
  sizeDeltaBytes: number;
  leftSha256: string | null;
  rightSha256: string | null;
}

export interface DeploymentDiffSummary {
  added: number;
  removed: number;
  modified: number;
  unchanged: number;
  totalLeftBytes: number;
  totalRightBytes: number;
  totalDeltaBytes: number;
}

export interface DeploymentManifestDiff {
  entries: DeploymentFileDiffEntry[];
  summary: DeploymentDiffSummary;
}

/**
 * Computes a deterministic file-level diff between two immutable deployment snapshots.
 */
export function computeDeploymentManifestDiff(
  leftFiles: DeploymentFileEntry[],
  rightFiles: DeploymentFileEntry[],
): DeploymentManifestDiff {
  const leftMap = new Map(leftFiles.map((f) => [f.path, f]));
  const rightMap = new Map(rightFiles.map((f) => [f.path, f]));
  const allPaths = Array.from(new Set([...leftMap.keys(), ...rightMap.keys()])).sort((a, b) =>
    a.localeCompare(b),
  );

  let added = 0;
  let removed = 0;
  let modified = 0;
  let unchanged = 0;
  let totalLeftBytes = 0;
  let totalRightBytes = 0;

  const entries: DeploymentFileDiffEntry[] = allPaths.map((path) => {
    const left = leftMap.get(path) ?? null;
    const right = rightMap.get(path) ?? null;

    if (left) totalLeftBytes += left.sizeBytes;
    if (right) totalRightBytes += right.sizeBytes;

    if (!left && right) {
      added += 1;
      return {
        path,
        status: 'added',
        leftSizeBytes: null,
        rightSizeBytes: right.sizeBytes,
        sizeDeltaBytes: right.sizeBytes,
        leftSha256: null,
        rightSha256: right.sha256,
      };
    }

    if (left && !right) {
      removed += 1;
      return {
        path,
        status: 'removed',
        leftSizeBytes: left.sizeBytes,
        rightSizeBytes: null,
        sizeDeltaBytes: -left.sizeBytes,
        leftSha256: left.sha256,
        rightSha256: null,
      };
    }

    if (left && right && left.sha256 !== right.sha256) {
      modified += 1;
      return {
        path,
        status: 'modified',
        leftSizeBytes: left.sizeBytes,
        rightSizeBytes: right.sizeBytes,
        sizeDeltaBytes: right.sizeBytes - left.sizeBytes,
        leftSha256: left.sha256,
        rightSha256: right.sha256,
      };
    }

    unchanged += 1;
    return {
      path,
      status: 'unchanged',
      leftSizeBytes: left?.sizeBytes ?? 0,
      rightSizeBytes: right?.sizeBytes ?? 0,
      sizeDeltaBytes: 0,
      leftSha256: left?.sha256 ?? null,
      rightSha256: right?.sha256 ?? null,
    };
  });

  return {
    entries,
    summary: {
      added,
      removed,
      modified,
      unchanged,
      totalLeftBytes,
      totalRightBytes,
      totalDeltaBytes: totalRightBytes - totalLeftBytes,
    },
  };
}

/**
 * Selects older non-active deployments eligible for retention pruning.
 * Never selects the currently active deployment or in-flight builds.
 */
export function selectRetentionDeletionCandidates<
  T extends { id: string; isActive: boolean; createdAt: string; status: string },
>(deployments: T[], activeDeploymentId: string | null, keepCount = 5): T[] {
  const safeKeepCount = Math.max(2, keepCount);
  const terminalNonActive = deployments
    .filter(
      (dep) =>
        !dep.isActive &&
        dep.id !== activeDeploymentId &&
        dep.status !== 'queued' &&
        dep.status !== 'building' &&
        dep.status !== 'uploading',
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  if (terminalNonActive.length <= safeKeepCount) {
    return [];
  }

  return terminalNonActive.slice(safeKeepCount);
}
