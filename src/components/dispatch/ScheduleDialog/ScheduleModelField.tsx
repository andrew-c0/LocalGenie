import { useModelStore } from "../../../stores/modelStore";
import {
  LOADED_MODEL_VALUE,
  modelIdOfValue,
  modelValueOf,
} from "../../../utils/dispatchScheduleForm";
import { shortName } from "../../../utils/format";
import { OptionDropdown } from "../../ui/OptionDropdown/OptionDropdown";

interface ScheduleModelFieldProps {
  /** The model each conversation runs on, or null for the model that is loaded. */
  modelId: string | null;
  onChange: (modelId: string | null) => void;
}

/**
 * The model a schedule's conversations run on: the model that is loaded (the default), or one of the installed models.
 * A saved model that is no longer installed stays in the list, marked, so the field never reads blank.
 */
export function ScheduleModelField({ modelId, onChange }: ScheduleModelFieldProps) {
  const models = useModelStore((s) => s.models);
  const installed = models.map((model) => model.name);
  const missing = modelId !== null && !installed.includes(modelId);

  const options = [
    {
      value: LOADED_MODEL_VALUE,
      label: "The model that is loaded",
      description: "Whatever model is loaded when the run starts",
    },
    ...models.map((model) => ({ value: model.name, label: shortName(model.name) })),
    ...(missing && modelId !== null
      ? [{ value: modelId, label: `${shortName(modelId)} (not installed)` }]
      : []),
  ];

  return (
    <OptionDropdown
      label="Model"
      fullWidth
      options={options}
      value={modelValueOf(modelId)}
      onChange={(value) => onChange(modelIdOfValue(value))}
    />
  );
}
