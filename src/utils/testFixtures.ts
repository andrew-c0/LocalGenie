import type { ChatSession, DispatchSchedule, DispatchTask, Message } from "../types";

/** A chat session for tests: the fields a list reads, the rest empty. */
export function sessionOf(overrides: Partial<ChatSession> & { id: string }): ChatSession {
  return {
    title: overrides.id,
    messages: [],
    messagesLoaded: true,
    messageCount: 0,
    hasFiles: false,
    latestReply: "",
    latestModelId: null,
    contextChars: 0,
    createdAt: 0,
    updatedAt: 0,
    pinned: false,
    ...overrides,
  };
}

/** A message for tests. */
export function messageOf(overrides: Partial<Message> = {}): Message {
  return { id: "m", role: "user", content: "", timestamp: 0, ...overrides };
}

/** A Dispatch task (background conversation) for tests, not a Hugging Face task (`hfTaskOf`). Its fields a list does not read are fixed values. */
export function dispatchTaskFixture(
  overrides: Partial<DispatchTask> & { id: string },
): DispatchTask {
  return {
    sessionId: `session-${overrides.id}`,
    goal: "goal",
    scheduleId: null,
    status: "done",
    allowedTools: [],
    notes: "",
    report: null,
    error: null,
    steps: 0,
    skills: [],
    useMemory: false,
    memory: [],
    createdAt: 0,
    startedAt: null,
    finishedAt: null,
    ...overrides,
  };
}

/** A Dispatch schedule for tests. */
export function scheduleFixture(
  overrides: Partial<DispatchSchedule> & { id: string },
): DispatchSchedule {
  return {
    name: overrides.id,
    goal: "goal",
    recurrence: '{"kind":"daily","time":"08:00"}',
    skillIds: [],
    modelId: null,
    sameConversation: false,
    useHistory: false,
    useMemory: true,
    enabled: true,
    nextRunAt: null,
    lastRunAt: null,
    lastTaskId: null,
    lastOutcome: null,
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}
