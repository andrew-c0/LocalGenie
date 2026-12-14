import { Button } from "@fluentui/react-components";
import { BeakerRegular, BookRegular, CloudArrowDownRegular } from "@fluentui/react-icons";
import type { ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { routeById } from "../../../navigation/routeUtils";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { SettingsSection } from "../../ui/SettingsSection/SettingsSection";

interface Step {
  /** The route the step's button opens. */
  routeId: string;
  icon: ReactElement;
  title: string;
  description: string;
}

const STEPS: Step[] = [
  {
    routeId: "models-huggingface",
    icon: <CloudArrowDownRegular />,
    title: "Find a model on Hugging Face",
    description: "Search GGUF models and download one to this device.",
  },
  {
    routeId: "models-aihub",
    icon: <BookRegular />,
    title: "Or take a Qualcomm AI Hub model",
    description: "Download a QAIRT or GGUF asset from the catalog.",
  },
  {
    routeId: "models-playground",
    icon: <BeakerRegular />,
    title: "Or a Playground model",
    description: "Image, speech and OCR models for the Playground.",
  },
];

/** With nothing installed, the landing shows these steps, each one a button to its page. */
export function ModelsSteps() {
  const navigate = useNavigate();
  return (
    <SettingsSection title="Get started">
      {STEPS.map((step) => (
        <SettingsRowCard
          key={step.routeId}
          title={step.title}
          description={step.description}
          icon={step.icon}
        >
          <Button
            appearance="secondary"
            onClick={() => navigate(routeById(step.routeId)?.path ?? "/models")}
          >
            Open
          </Button>
        </SettingsRowCard>
      ))}
    </SettingsSection>
  );
}
