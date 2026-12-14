import { SettingsReset } from "../../ui/SettingsReset/SettingsReset";

interface Props {
  /** The model whose settings reset, named in the confirmation. */
  modelName: string;
  /** The model is loaded: its load-time settings keep their values on reset. */
  isModelLoaded: boolean;
  /** Puts the settings back to the defaults. Called only after the user confirms. */
  onReset: () => void;
}

/** The Per model reset: the More expander with Reset to defaults, which says what the model's reset keeps. */
export default function ModelSettingsReset({ modelName, isModelLoaded, onReset }: Props) {
  return (
    <SettingsReset
      description={
        isModelLoaded
          ? "Restores the defaults. The load-time settings keep their values while the model is loaded."
          : "Deletes the saved settings for this model."
      }
      confirmTitle="Reset model settings"
      confirmMessage={
        isModelLoaded ? (
          <>
            Restore the defaults for <strong>{modelName}</strong>? Its load-time settings stay as
            they are, because the model is loaded. This cannot be undone.
          </>
        ) : (
          <>
            Delete the saved settings for <strong>{modelName}</strong> and restore the defaults?
            This cannot be undone.
          </>
        )
      }
      onReset={onReset}
    />
  );
}
