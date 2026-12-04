import { useAsyncData } from "../../hooks/useAsyncData";
import { fetchSetupModel, type SetupModelInfo } from "../../services/setup";
import { RECOMMENDED_CHAT_MODELS } from "../../utils/setupModels";

/** The recommended models' Hugging Face details, loaded together. One failed read fails the list, with a retry. */
export function useRecommendedModels() {
  return useAsyncData<SetupModelInfo[]>("setup-recommended-models", () =>
    Promise.all(RECOMMENDED_CHAT_MODELS.map((model) => fetchSetupModel(model.repoId))),
  );
}
