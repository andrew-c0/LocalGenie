// Dispatch: background conversations, memory, skills, schedules and history search.

/** One past Dispatch conversation a `search_history` call found (`dispatch_history_search`). */
export interface HistoryHit {
  sessionId: string;
  taskId: string;
  title: string;
  /** True when a schedule started the conversation. */
  scheduled: boolean;
  /** When the matching note was written, in milliseconds since the Unix epoch. */
  at: number;
  /** The part of the conversation that matched the query. */
  snippet: string;
  /** The conversation's answer, when it has one. */
  answer: string | null;
}

/**
 * Where a Dispatch conversation stands. `queued` waits for the running turn; `running` is a turn in progress;
 * `done` is a turn that ended with a reply ("Ready"); `interrupted` is a turn the app stopped when it closed.
 * `needs_you` is a turn waiting for the user's approval of a tool call. It still holds the model.
 */
export type DispatchStatus =
  "queued" | "running" | "needs_you" | "done" | "failed" | "stopped" | "interrupted";

/** Limits an earlier version stored. The backend still returns them as zeros; nothing reads them now. */
export interface DispatchLimits {
  maxSteps: number;
  maxMinutes: number;
}

/** A Dispatch conversation, as `dispatch_list` and `dispatch_create` return it. Its messages live in `sessionId`. */
export interface DispatchTask {
  id: string;
  sessionId: string;
  /** The first message the conversation was started with. It is the session's title. */
  goal: string;
  /** The schedule that started this conversation, or null when it was started by hand. */
  scheduleId: string | null;
  status: DispatchStatus;
  allowedTools: string[];
  limits: DispatchLimits;
  notes: string;
  report: string | null;
  error: string | null;
  steps: number;
  /** The skills attached at creation: a snapshot, unchanged by later edits to the skill. */
  skills: AttachedSkill[];
  /** Whether the conversation uses Dispatch memory. Set at creation; a scheduled run that reuses it sets it again. */
  useMemory: boolean;
  /** The active memory entries the conversation was given: a snapshot, unchanged by later edits to the memory. */
  memory: string[];
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
}

/** Whether a Dispatch memory entry is kept (`active`) or only suggested by a conversation, waiting for the user. */
export type DispatchMemoryStatus = "active" | "suggested";

/** A fact about the user kept for Dispatch conversations. Suggestions wait until the user accepts them. */
export interface DispatchMemory {
  id: string;
  content: string;
  status: DispatchMemoryStatus;
  /** The conversation that suggested the entry, or null when the user wrote it. */
  sourceTaskId: string | null;
  createdAt: number;
  updatedAt: number;
}

/** What Settings sends to add or edit an entry. Saving a suggestion accepts it. A null id adds one. */
export interface DispatchMemoryInput {
  id: string | null;
  content: string;
}

/** A skill as a Dispatch conversation keeps it: its name and text, frozen when the conversation is created. */
export interface AttachedSkill {
  name: string;
  body: string;
}

/** A Dispatch skill as Settings lists it: text the model follows when it is attached to a conversation. */
export interface DispatchSkill {
  id: string;
  name: string;
  description: string;
  body: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

/** What Settings sends to save a skill. A null id creates one; `enabled` is always sent. */
export interface DispatchSkillInput {
  id: string | null;
  name: string;
  description: string;
  body: string;
  enabled: boolean;
}

/** A Dispatch schedule as the list returns it: a saved goal started on a recurrence, with its last run. */
export interface DispatchSchedule {
  id: string;
  name: string;
  /** The first message of each conversation the schedule starts. */
  goal: string;
  /** The recurrence as JSON text (see `utils/dispatchSchedule.ts`). */
  recurrence: string;
  /** The skills attached to each conversation. A skill that is off or deleted is left out when it runs. */
  skillIds: string[];
  /** The model each conversation runs on, or null for the model that is loaded. */
  modelId: string | null;
  /** True when each run goes into the conversation the last run started (while it exists), not a new one. */
  sameConversation: boolean;
  /** With sameConversation, true when the model also sees the earlier runs. Off: each run starts fresh for the model. */
  useHistory: boolean;
  /** True when the conversations the schedule starts use Dispatch memory (a new conversation's choice). */
  useMemory: boolean;
  enabled: boolean;
  /** When the next run is due (epoch ms), or null when none is set. */
  nextRunAt: number | null;
  lastRunAt: number | null;
  /** The conversation the last run started, or null when it started none. */
  lastTaskId: string | null;
  /** What the last run did, in words for the schedule's row. */
  lastOutcome: string | null;
  createdAt: number;
  updatedAt: number;
}

/** What the schedule form sends to save a schedule. A null id creates one. */
export interface DispatchScheduleInput {
  id: string | null;
  name: string;
  goal: string;
  recurrence: string;
  skillIds: string[];
  modelId: string | null;
  sameConversation: boolean;
  useHistory: boolean;
  useMemory: boolean;
  enabled: boolean;
  nextRunAt: number | null;
}

/** The record of one scheduler decision: when it ran, the next due time, the conversation started and what happened. */
export interface DispatchScheduleRun {
  id: string;
  lastRunAt: number;
  nextRunAt: number | null;
  lastTaskId: string | null;
  outcome: string;
}

/**
 * The fields `dispatch_update` changes. A field left out is not changed. `report` and `error` take null
 * to clear them; the other fields take a value only.
 */
export interface DispatchPatch {
  status?: DispatchStatus;
  notes?: string;
  steps?: number;
  startedAt?: number;
  finishedAt?: number;
  report?: string | null;
  error?: string | null;
  /** Replaces the skills the conversation keeps: a snapshot taken now. */
  skills?: AttachedSkill[];
  /** Replaces the tools the conversation may use: the record taken now. */
  allowedTools?: string[];
  /** Replaces the memory the conversation keeps: a snapshot taken now. */
  memory?: string[];
  /** Replaces the flag that says whether the conversation uses memory. False stores no memory. */
  useMemory?: boolean;
}

/** What `dispatch_create` takes: the goal, the recorded tools and skills, the schedule, and the memory the conversation keeps. */
export interface DispatchCreateInput {
  goal: string;
  allowedTools: string[];
  skills: AttachedSkill[];
  /** The schedule that starts the conversation, or null for one started by hand. */
  scheduleId: string | null;
  /** The active memory entries the conversation keeps (empty when memory is not used). */
  memory: string[];
  /** True when the conversation uses Dispatch memory. */
  useMemory: boolean;
}
