import { contextWindowFor, DEFAULT_CONTEXT_WINDOW } from "../../../utils/modelSettings";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import SystemPromptEditor from "../SystemPromptEditor/SystemPromptEditor";
import type { ModelSettingsForm } from "../useModelSettingsForm";

interface Props {
  form: ModelSettingsForm;
}

/** The system prompt blocks sent before every conversation. */
export default function SystemPromptSection({ form }: Props) {
  const { settings, nativeContext, changeNow } = form;

  return (
    <SettingsExpander
      title="System prompt"
      description="Sent before every conversation. Add text, or a .txt or .md file that is read on every send."
    >
      <SystemPromptEditor
        blocks={settings.systemBlocks ?? []}
        onChange={(blocks) => changeNow("systemBlocks", blocks)}
        contextWindow={contextWindowFor(settings, nativeContext) ?? DEFAULT_CONTEXT_WINDOW}
      />
    </SettingsExpander>
  );
}
