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
export type InterfaceTheme = 'office' | 'stark';
export type MainSurface = 'canvas' | 'project';

export interface GitHubPrSummary {
  number: number;
  title: string;
  state: 'open' | 'merged' | 'closed' | string;
  url: string;
  createdAt: string;
  mergedAt: string;
  cycleHours: number | null;
  draft: boolean;
  headRef: string;
}

export interface LinkedScionRun {
  id: string;
  name: string;
  roleLabel: string;
  department: string;
  officeStatus: OfficeStatus;
  activity: string;
  model: string;
  createdAt: string;
  updatedAt: string;
  scionUrl: string;
}

export interface GitHubIssueItem {
  number: number;
  title: string;
  state: 'open' | 'closed' | string;
  stage: 'shipped' | 'closed' | 'in_factory' | 'guardrail_paused' | 'queued_factory' | 'triage' | string;
  url: string;
  labels: string[];
  category: string;
  impact: string;
  source: string;
  isFactory: boolean;
  milestone: string;
  createdAt: string;
  closedAt: string;
  updatedAt: string;
  createdTs: number;
  cycleHours: number | null;
  cycleLabel: string;
  comments: number;
  bodyPreview: string;
  linkedPrs: GitHubPrSummary[];
  scionRuns: LinkedScionRun[];
  sprintId: string | null;
}

export interface DimensionRow {
  key: string;
  open: number;
  closed: number;
  total: number;
}

export interface GitHubDashboardData {
  mode: 'live' | 'demo';
  configured: boolean;
  repo: string;
  generatedAt: string;
  error: string | null;
  kpis: {
    totalIssues: number;
    openIssues: number;
    closedIssues: number;
    closureRatePct: number;
    factoryIssues: number;
    scionLinkedIssues: number;
    mergedPrs: number;
    openPrs: number;
    highImpactOpen: number;
    medianCycleHours: number | null;
    medianCycleLabel: string;
  };
  funnel: Array<{ stage: string; count: number; pct: number }>;
  dimensions: {
    categories: DimensionRow[];
    impacts: DimensionRow[];
    sources: DimensionRow[];
    milestones: DimensionRow[];
    topLabels: Array<{ key: string; count: number }>;
    specialists: Array<{ key: string; count: number }>;
  };
  timeline: Array<{
    date: string;
    opened: number;
    closed: number;
    mergedPrs: number;
  }>;
  issues: GitHubIssueItem[];
  prs: GitHubPrSummary[];
}

export type StoryMood =
  | 'sparkle'
  | 'handoff'
  | 'typing'
  | 'celebrate'
  | 'plot_twist'
  | 'question'
  | 'chill';

export interface StoryBeat {
  id: string;
  stepNumber: number;
  kind: 'agent_spawn' | 'handoff' | 'message' | 'complete' | 'plot_twist' | 'waiting' | 'finale';
  actLabel: string;
  starkActLabel?: string;
  mood: StoryMood;
  agentId: string;
  agentName: string;
  roleKey: string;
  roleLabel: string;
  nickname: string;
  starkCallsign?: string;
  emoji: string;
  department: string;
  status: OfficeStatus;
  handoffFromId?: string | null;
  handoffToId?: string | null;
  headline: string;
  starkHeadline?: string;
  narration: string;
  starkNarration?: string;
  speechBubble: string;
  starkSpeechBubble?: string;
  funFact: string;
  starkFunFact?: string;
  rawText: string;
  timestamp: string;
  ts: number;
}

export interface SprintCastMember {
  roleKey: string;
  roleLabel: string;
  nickname: string;
  emoji: string;
  accentColor: string;
  agentId: string;
}

export interface SprintEpisode {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  outcome: 'shipped' | 'plot_twist' | 'recorded';
  startedAt: string;
  endedAt: string;
  startTs: number;
  endTs: number;
  durationLabel: string;
  agentIds: string[];
  cast: SprintCastMember[];
  runCount: number;
  messageCount: number;
  handoffCount: number;
  beats: StoryBeat[];
}

export interface CastGuideEntry {
  roleKey: string;
  roleLabel: string;
  nickname: string;
  emoji: string;
  tagline: string;
  scionPower: string;
  roomTip: string;
  starkCallsign?: string;
  starkTagline?: string;
  starkPower?: string;
  starkSector?: string;
  seenInHub: boolean;
}

export interface SprintsPayload {
  mode: 'live' | 'demo';
  sprints: SprintEpisode[];
  castGuide: CastGuideEntry[];
  funFacts: string[];
  agents: OfficeAgent[];
}

