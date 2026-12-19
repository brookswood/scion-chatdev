export type OfficeStatus = 'working' | 'waiting' | 'error' | 'completed' | 'idle';

export type DepartmentId =
  | 'strategy'
  | 'design'
  | 'architecture'
  | 'engineering'
  | 'qa_release'
  | 'lounge';

export interface HubStatus {
  connected: boolean;
  status: string;
  scionVersion: string;
  uptime: string;
  endpoint: string;
  error: string | null;
}

export interface ProjectSummary {
  id: string;
  name: string;
  slug: string;
  gitRemote: string;
}

export interface OfficeMessage {
  id: string;
  projectId: string;
  sender: string;
  senderId: string;
  recipient: string;
  recipientId: string;
  agentId: string;
  conversationId: string;
  type: string;
  text: string;
  snippet: string;
  read: boolean;
  createdAt: string;
  ts: number;
}

export interface OfficeAgent {
  id: string;
  name: string;
  slug: string;
  template: string;
  projectId: string;
  projectName: string;
  department: Exclude<DepartmentId, 'lounge'>;
  roleKey: string;
  roleLabel: string;
  accentColor: string;
  phase: string;
  activity: string;
  officeStatus: OfficeStatus;
  isActive: boolean;
  harness: string;
  model: string;
  containerStatus: string;
  detailMessage: string;
  taskGroup: string | null;
  createdAt: string;
  updatedAt: string;
  createdTs: number;
  updatedTs: number;
  latestSpeech: string;
  latestSpeechAt: string;
  latestSpeechTs: number;
  recentMessages: OfficeMessage[];
  runCount: number;
  isRoleRepresentative: boolean;
  historyIds?: string[];
  scionUrl: string;
}

export interface OfficeHandoff {
  id: string;
  fromAgentId: string;
  toAgentId: string;
  fromRole: string;
  toRole: string;
  label: string;
  ts: number;
  kind: 'message' | 'task_handoff';
}

export interface DepartmentMeta {
  id: DepartmentId;
  label: string;
  subtitle: string;
  accent: string;
}

export interface OfficeSnapshot {
  mode: 'live' | 'demo';
  generatedAt: string;
  serverTime: number;
  hub: HubStatus;
  scionPublicUrl: string;
  allowSendMessage: boolean;
  departments: DepartmentMeta[];
  projects: ProjectSummary[];
  counts: {
    total: number;
    roles: number;
    working: number;
    waiting: number;
    error: number;
    completed: number;
    idle: number;
  };
  agents: OfficeAgent[];
  messages: OfficeMessage[];
  handoffs: OfficeHandoff[];
  templates: Array<{
    id: string;
    name: string;
    department: string;
    roleKey: string;
    roleLabel: string;
    accentColor: string;
  }>;
}

export interface ReplayEvent {
  id: string;
  ts: number;
  timestamp: string;
  kind: 'agent_spawn' | 'agent_state' | 'message';
  agentId: string;
  agentName: string;
  roleLabel: string;
  department: string;
  status: OfficeStatus;
  text: string;
}

export type ViewFilter = 'roles' | 'active' | 'all';
export type SeatingMode = 'dynamic' | 'desks';
