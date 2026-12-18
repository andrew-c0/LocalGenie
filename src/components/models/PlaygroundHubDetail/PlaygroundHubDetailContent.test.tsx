import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { PlaygroundHubDetailContent } from "./PlaygroundHubDetailContent";
import type {
  PlaygroundHubDetailView,
  PlaygroundHubItem,
  PlaygroundHubKind,
} from "./playgroundHubDetail";

// No DOM library is installed, so the page is rendered to markup. Clicking Try again is the RetryBlock's job; this
// checks that the shared page shows the retry for a failed list refresh whichever hub it belongs to.

interface TestItem extends PlaygroundHubItem {
  fileName: string;
}

const ITEM: TestItem = {
  name: "Test item",
  fileName: "test-item.bin",
  sizeBytes: 1024,
  unsupportedReason: null,
};

function kindOf(subject: string, toolTitle: string): PlaygroundHubKind<TestItem> {
  return {
    title: "Test model",
    loadingSubtitle: "Reading the list.",
    subject,
    notListedMessage: "Not listed.",
    backPath: "/models",
    toolTitle,
    subtitle: "A test model.",
    fileNameOf: (item) => item.fileName,
    source: { label: "Source", url: "https://example.com" },
    openSource: { label: "Open source", open: () => undefined },
    factsOf: () => [],
  };
}

function viewOf(error: string | null): PlaygroundHubDetailView<TestItem> {
  return {
    status: "ready",
    item: ITEM,
    error,
    retry: () => undefined,
    download: null,
    installed: null,
    deletion: {
      pendingModel: null,
      deletingModelId: null,
      requestDelete: () => undefined,
      cancelDelete: () => undefined,
      confirmDelete: () => undefined,
    },
    downloadBlockedReason: null,
    startDownload: () => undefined,
    openTool: () => null,
  };
}

function renderPage(
  kind: PlaygroundHubKind<TestItem>,
  view: PlaygroundHubDetailView<TestItem>,
): string {
  return renderToStaticMarkup(
    <MemoryRouter>
      <PlaygroundHubDetailContent kind={kind} item={ITEM} view={view} />
    </MemoryRouter>,
  );
}

describe("PlaygroundHubDetailContent list refresh failure", () => {
  it("shows a compact Try again for a failed refresh, on the speech hub too", () => {
    const markup = renderPage(kindOf("GitHub releases", "Audio"), viewOf("offline"));
    expect(markup).toContain("retry-block__compact");
    expect(markup).toContain("Try again");
    expect(markup).toContain("Test item");
  });

  it("shows the same Try again on the upscaling hub", () => {
    const markup = renderPage(kindOf("Hugging Face", "Image upscaling"), viewOf("offline"));
    expect(markup).toContain("retry-block__compact");
    expect(markup).toContain("Try again");
  });

  it("shows no retry when the list read", () => {
    const markup = renderPage(kindOf("GitHub releases", "Audio"), viewOf(null));
    expect(markup).not.toContain("Try again");
    expect(markup).not.toContain("retry-block__compact");
  });
});
