import type { ReactNode } from "react";
import type { ImageForm, ImageModel } from "../../../../types";
import { Flex } from "../../../ui/Flex/Flex";
import { NegativePromptField } from "../ImageSettingsFields/NegativePromptField";
import { SeedFields } from "../ImageSettingsFields/SeedFields";
import { StepsCfgFields } from "../ImageSettingsFields/StepsCfgFields";

interface AdvancedSettingsProps {
  form: ImageForm;
  /** The selected model. Its capabilities decide which fields can be changed. */
  model: ImageModel | null;
  onChange: (patch: Partial<ImageForm>) => void;
  /** One more field for the settings row, e.g. a tool's own strength. */
  extra?: ReactNode;
}

/**
 * The advanced fields of the image tools: the negative prompt above one row of steps, CFG scale and seed. The tool's
 * advanced panel holds them; the panel is closed while a job runs.
 */
export function AdvancedSettings({ form, model, onChange, extra }: AdvancedSettingsProps) {
  return (
    <Flex direction="column" gap="m">
      <NegativePromptField
        value={form.negativePrompt}
        model={model}
        onChange={(negativePrompt) => onChange({ negativePrompt })}
      />
      <Flex gap="m" wrap align="start">
        <StepsCfgFields form={form} model={model} onChange={onChange} />
        <SeedFields form={form} onChange={onChange} />
        {extra}
      </Flex>
    </Flex>
  );
}
