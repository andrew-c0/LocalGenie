import { Switch } from "@fluentui/react-components";
import { useToolStore } from "../../../stores/toolStore";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

const LABEL = "Read pages that need JavaScript";
const HELP =
  "When a page is built by JavaScript and the plain download has almost no text, the page is opened in a hidden, private browser window with no access to the app, and its finished text is read. Downloads, pop-ups and local network addresses are blocked. Turn off to read only the plain download.";

/** The `web_fetch` option that lets it render a page built by JavaScript, in a hidden window. On by default. */
export function RenderPagesBlock() {
  const renderPages = useToolStore((s) => s.renderPages);
  const setRenderPages = useToolStore((s) => s.setRenderPages);

  return (
    <SettingsRowCard title={LABEL} help={HELP}>
      <Switch
        aria-label={LABEL}
        checked={renderPages}
        onChange={(_, data) => void setRenderPages(data.checked)}
      />
    </SettingsRowCard>
  );
}
