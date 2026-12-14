import { Body, Meta } from "../../ui/Typography/Typography";
import "./ConversationNotes.css";

/** The conversation's notes: the plan the assistant keeps for itself. Read-only. */
export function ConversationNotes({ notes }: { notes: string }) {
  if (notes.trim() === "") return <Meta>The conversation has not written any notes yet.</Meta>;
  return <Body className="conversation-notes">{notes}</Body>;
}
