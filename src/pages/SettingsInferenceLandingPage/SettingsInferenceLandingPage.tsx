import { SectionLanding } from "../../components/ui/SectionLanding/SectionLanding";
import { routeById } from "../../navigation/routeUtils";

const INFERENCE_ROUTE_ID = "settings-inference";

/** Inference & Sampling landing: the title, then one row each for All models, Per model and Dispatch. */
export default function SettingsInferenceLandingPage() {
  return (
    <SectionLanding
      sectionId={INFERENCE_ROUTE_ID}
      title={routeById(INFERENCE_ROUTE_ID)?.title ?? "Inference & Sampling"}
      subtitle={routeById(INFERENCE_ROUTE_ID)?.description ?? ""}
    />
  );
}
