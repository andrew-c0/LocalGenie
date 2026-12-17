/**
 * Route metadata for the whole app: the sidebar items, the cards on each section landing and the
 * breadcrumb labels. Plain typed data, no state. The paths must match the routes declared in
 * `Navigation.tsx`, which is the only place routes are declared. The sections live in the sibling
 * `*Routes.ts` files; this file holds the top-level list and the Overview, Chat and Dispatch sections.
 */

import { BotRegular, ChatRegular, ClockRegular, GridRegular } from "@fluentui/react-icons";
import { createElement } from "react";
import { BENCHMARKS_ROUTE } from "./benchmarkRoutes";
import { MODELS_ROUTE } from "./modelRoutes";
import { PLAYGROUND_ROUTE } from "./playgroundRoutes";
import type { RouteMeta } from "./routeMeta";
import { SETTINGS_ROUTE } from "./settingsRoutes";

export * from "./routeMeta";

/** Overview has no landing of its own; it is the app's home page, the path `/`. */
export const OVERVIEW_ROUTE: RouteMeta = {
  id: "overview",
  path: "/",
  title: "Overview",
  icon: createElement(GridRegular),
  description: "Server state, installed models and recent generation speeds.",
};

/** Top-level sections in sidebar order. The first entry is the Overview. */
export const ROUTES: RouteMeta[] = [
  OVERVIEW_ROUTE,
  MODELS_ROUTE,
  {
    id: "chat",
    path: "/chat",
    title: "Chat",
    icon: createElement(ChatRegular),
    description: "Talk to a loaded model, with text, images and audio.",
    children: [
      // Before `chat-conversation`: the route matcher takes the first match, and `history` would read as a session id.
      {
        id: "chat-history",
        path: "/chat/history",
        title: "All conversations",
        icon: createElement(ChatRegular),
        description: "Every chat, searchable, grouped by date.",
      },
      {
        id: "chat-conversation",
        path: "/chat/:sessionId",
        title: "Conversation",
        icon: createElement(ChatRegular),
        description: "One conversation with a loaded model.",
      },
    ],
  },
  {
    id: "dispatch",
    path: "/dispatch",
    title: "Dispatch",
    icon: createElement(BotRegular),
    description: "Long-running conversations LocalGenie works on in the background.",
    children: [
      // Before `dispatch-task`: the route matcher takes the first match, and `history` and `schedules` would read as
      // conversation ids.
      {
        id: "dispatch-history",
        path: "/dispatch/history",
        title: "All conversations",
        icon: createElement(BotRegular),
        description: "Every Dispatch conversation, searchable, grouped by date.",
      },
      {
        id: "dispatch-schedules",
        path: "/dispatch/schedules",
        title: "Schedules",
        icon: createElement(ClockRegular),
        description: "Conversations Dispatch starts on a timer, while LocalGenie is open.",
      },
      {
        id: "dispatch-task",
        path: "/dispatch/:taskId",
        title: "Conversation",
        icon: createElement(BotRegular),
        description: "One Dispatch conversation: its transcript and plan.",
        // The page names the crumb with the conversation's first message once it has loaded, so the id never shows.
        titleCrumb: true,
      },
    ],
  },
  PLAYGROUND_ROUTE,
  BENCHMARKS_ROUTE,
  SETTINGS_ROUTE,
];
