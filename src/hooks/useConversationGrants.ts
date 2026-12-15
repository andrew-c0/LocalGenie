import { useToolStore } from "../stores/toolStore";
import type { ToolGrant } from "../types";

const NO_GRANTS: ToolGrant[] = [];

/**
 * The grants of one conversation, and the way to revoke one, for the tools popup's revoke list. A draft (no session
 * yet) has none.
 */
export function useConversationGrants(sessionId: string | null): {
  grants: ToolGrant[];
  revoke: (grant: ToolGrant) => void;
} {
  const grants = useToolStore((s) =>
    sessionId === null ? NO_GRANTS : (s.chatGrants[sessionId] ?? NO_GRANTS),
  );
  const revokeGrant = useToolStore((s) => s.revokeGrant);
  return {
    grants,
    revoke: (grant) => {
      void revokeGrant(grant.sessionId, grant.toolName, grant.target);
    },
  };
}
