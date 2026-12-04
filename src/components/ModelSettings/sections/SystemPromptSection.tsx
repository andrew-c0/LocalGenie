import { contextWindowFor, DEFAULT_CONTEXT_WINDOW } from "../../../utils/modelSettings";
import { SettingSection } from "../../ui/SettingSection/SettingSection";
import SystemPromptEditor from "../SystemPromptEditor/SystemPromptEditor";
import type { ModelSettingsForm } from "../useModelSettingsForm";

interface Props {
  form: ModelSettingsForm;
}

/** The system prompt blocks sent before every conversation. */
export default function SystemPromptSection({ form }: Props) {
  const { settings, update, nativeContext } = form;

  return (
    <SettingSection
      value="system-prompt"
      title="System prompt"
      description="Sent before every conversation."
      help="Add text, or a .txt or .md file that is read on every send."
    >
      <SystemPromptEditor
        blocks={settings.systemBlocks ?? []}
        onChange={(blocks) => update("systemBlocks", blocks)}
        contextWindow={contextWindowFor(settings, nativeContext) ?? DEFAULT_CONTEXT_WINDOW}
      />
    </SettingSection>
  );
}
