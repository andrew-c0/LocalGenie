import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ToolGrant } from "../../../../types";
import { toolLabel } from "../../../../utils/toolLines";
import { ToolGrantList } from "./ToolGrantList";

// No DOM library is installed, so the list is rendered to markup. Clicking Remove is covered by the store test
// (`revokeGrant`); this checks what the list shows.

const NO_ONE = () => undefined;

const hostGrant: ToolGrant = {
  sessionId: "chat-1",
  toolName: "web_fetch",
  target: "example.com",
  createdAt: 1,
};

const folderGrant: ToolGrant = {
  sessionId: "chat-1",
  toolName: "read_text_file",
  target: "C:\\Users\\me\\docs",
  createdAt: 2,
};

const wholeToolGrant: ToolGrant = {
  sessionId: "chat-1",
  toolName: "web_search",
  target: "",
  createdAt: 3,
};

describe("ToolGrantList", () => {
  it("renders nothing when the conversation has no grants", () => {
    const html = renderToStaticMarkup(
      <ToolGrantList grants={[]} tools={[]} inDispatch={false} onRevoke={NO_ONE} />,
    );

    expect(html).toBe("");
  });

  it("shows the section title, and one row per grant with its label and a Remove button", () => {
    const html = renderToStaticMarkup(
      <ToolGrantList
        grants={[hostGrant, folderGrant]}
        tools={[]}
        inDispatch={false}
        onRevoke={NO_ONE}
      />,
    );

    expect(html).toContain("Allowed in this conversation");
    expect(html).toContain("Allow example.com for this chat");
    expect(html).toContain("Allow the folder C:\\Users\\me\\docs for this chat");
    expect(html.match(/>Remove</g)).toHaveLength(2);
  });

  it("names the conversation, not the chat, in Dispatch", () => {
    const html = renderToStaticMarkup(
      <ToolGrantList grants={[hostGrant]} tools={[]} inDispatch onRevoke={NO_ONE} />,
    );

    expect(html).toContain("Allow example.com for this conversation");
  });

  it("names a whole-tool grant by the tool's label", () => {
    const html = renderToStaticMarkup(
      <ToolGrantList grants={[wholeToolGrant]} tools={[]} inDispatch={false} onRevoke={NO_ONE} />,
    );

    expect(html).toContain(`Allow ${toolLabel("web_search")} for this chat`);
  });
});
