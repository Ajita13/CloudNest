# Deployment & Build Engine Workflow

CloudNest deploys websites using an immutable versioned snapshot model backed by an 8-state job lifecycle (`build_jobs`) and transactional project lifecycle fencing.

## 8-State Build Pipeline

```mermaid
stateDiagram-v2
  [*] --> QUEUED: POST /api/deploy (idempotencyKey checked)
  QUEUED --> PROCESSING: Worker / Runner claims lease
  QUEUED --> CANCELLED: POST /api/deployments/[id]/cancel
  PROCESSING --> BUILDING: Acquire project mutation lease
  BUILDING --> VALIDATING: Optimize HTML/CSS/JS & verify index.html
  VALIDATING --> DEPLOYING: Isolated tmp workspace check passes
  DEPLOYING --> PUBLISHED: Write immutable snapshot + atomic live flip
  BUILDING --> FAILED: Unrecoverable error / dead-letter
  VALIDATING --> FAILED: Blocked file extension or traversal
  DEPLOYING --> FAILED: Storage failure (prior live deployment preserved)
  PROCESSING --> QUEUED: Crashed worker lease reclaimed (attempt < maxAttempts)
  FAILED --> [*]
  CANCELLED --> [*]
  PUBLISHED --> [*]
```

## Step-by-Step Execution

1. **Enqueue & Deduplicate (`enqueueBuildJob`)**: Checks `build_jobs` for active matching `idempotencyKey` on the project to avoid duplicate concurrent builds.
2. **Mutation Lease & Deletion Quiescence**: `withProjectMutationLease` ensures project deletion drains active Storage mutations before bucket cleanup.
3. **Build & Optimization**: Compiles Visual Builder drafts if source files are absent, reads workspace blobs, minifies safe CSS/HTML, and verifies `index.html`.
4. **Isolated Static Validation (`runIsolatedStaticBuildValidation`)**: Materializes artifacts into a temporary `os.tmpdir()/cloudnest-build-*` directory, rejects path traversal (`..`) and executable/server scripts (`.php`, `.exe`, `.sh`, etc.), checks byte limits, and removes the temporary folder unconditionally in `finally`.
5. **Immutable Snapshot & Atomic Promotion**:
   - Uploads artifacts under `sites/{slug}/v{N}/...`.
   - Updates `projects/{id}.activeDeploymentId` atomically inside `runProjectMutationTransaction`.
   - **Failure Safety**: If any stage fails or is cancelled, `activeDeploymentId` and the previously `live` release remain completely untouched.
6. **Version Diff & Retention (`GET /api/deployments/compare`, `pruneDeploymentRetention`)**:
   - Compares SHA-256 manifests (`added`, `modified`, `removed`, `unchanged`, byte deltas) between releases.
   - Prunes old superseded deployments while strictly skipping `activeDeploymentId`.
