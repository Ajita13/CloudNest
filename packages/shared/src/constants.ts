export const WEBSOCKET_EVENTS = {
  BUILD_STATUS: 'build:status',
  BUILD_LOG: 'build:log',
  DEPLOY_LIVE: 'deploy:live',
  UPTIME_CHANGE: 'uptime:change',
  NOTIFICATION_NEW: 'notification:new',
  ANALYTICS_TICK: 'analytics:tick',
  COLLAB_PRESENCE: 'collab:presence',
} as const;

export type WebSocketEventName = (typeof WEBSOCKET_EVENTS)[keyof typeof WEBSOCKET_EVENTS];

export const DEPLOYMENT_STATUSES = ['QUEUED', 'BUILDING', 'UPLOADING', 'LIVE', 'FAILED'] as const;
export type DeploymentStatus = (typeof DEPLOYMENT_STATUSES)[number];

export const TEAM_ROLES = ['OWNER', 'EDITOR', 'VIEWER'] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];
