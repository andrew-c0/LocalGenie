import { describe, expect, it } from "vitest";
import {
  type ChatSubmitState,
  canSubmitChat,
  chatBusyNote,
  chatPlaceholder,
  messagesNote,
  newChatNote,
  newChatPlaceholder,
} from "./chatSubmit";

const ready: ChatSubmitState = {
  busy: false,
  dispatchRunning: false,
  cliLock: null,
  serverRunning: true,
};

describe("canSubmitChat", () => {
  it("is true when nothing is busy, the CLI is installed and the server runs", () => {
    expect(canSubmitChat(ready)).toBe(true);
  });

  it("is false while a reply or summary runs, in any chat", () => {
    expect(canSubmitChat({ ...ready, busy: true })).toBe(false);
  });

  it("is false while a Dispatch turn holds the model", () => {
    expect(canSubmitChat({ ...ready, dispatchRunning: true })).toBe(false);
  });

  it("is false when the CLI is missing, with the reason kept out of the answer", () => {
    expect(canSubmitChat({ ...ready, cliLock: "Install the GenieX CLI" })).toBe(false);
  });

  it("is false when the server is stopped", () => {
    expect(canSubmitChat({ ...ready, serverRunning: false })).toBe(false);
  });
});

describe("newChatPlaceholder", () => {
  it("says that typing starts a conversation, and names a missing CLI", () => {
    expect(newChatPlaceholder(null)).toBe(
      "Type to start a new conversation… (Shift+Enter for new line)",
    );
    expect(newChatPlaceholder("CLI missing")).toBe("Install the GenieX CLI to chat");
  });
});

describe("newChatNote", () => {
  const ready: ChatSubmitState = {
    busy: false,
    dispatchRunning: false,
    cliLock: null,
    serverRunning: true,
  };

  it("explains a stopped server, a missing CLI first", () => {
    expect(newChatNote({ ...ready, serverRunning: false })).toBe(
      "Start the server from the model selector to chat",
    );
    expect(newChatNote({ ...ready, cliLock: "CLI missing", serverRunning: false })).toBe(
      "CLI missing",
    );
  });

  it("names what holds the model, and is empty when nothing does", () => {
    expect(newChatNote({ ...ready, dispatchRunning: true })).toBe("Dispatch is using the model");
    expect(newChatNote({ ...ready, busy: true })).toBe("Another chat is using the model.");
    expect(newChatNote(ready)).toBeNull();
  });
});

describe("chatPlaceholder", () => {
  it("asks for the CLI first, then for the server", () => {
    expect(chatPlaceholder("CLI missing", true)).toBe("Install the GenieX CLI to chat");
    expect(chatPlaceholder(null, false)).toBe("Start the GenieX server to chat");
    expect(chatPlaceholder(null, true)).toBe("Type a message… (Shift+Enter for new line)");
  });
});

describe("chatBusyNote", () => {
  it("names Dispatch first, then another chat", () => {
    expect(chatBusyNote(true, true)).toBe("Dispatch is using the model");
    expect(chatBusyNote(false, true)).toBe("Another chat is using the model.");
    expect(chatBusyNote(false, false)).toBeNull();
  });
});

describe("messagesNote", () => {
  it("says nothing once the messages are loaded", () => {
    expect(messagesNote("loaded")).toBeNull();
  });

  it("says the conversation is loading, or that it could not be loaded", () => {
    expect(messagesNote("loading")).toBe("Loading the conversation…");
    expect(messagesNote("error")).toBe("The conversation could not be loaded. Try again above.");
  });
});
