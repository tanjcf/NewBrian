import type { ModelConfig } from "@codex-forge/protocol";
import { preserveCustomModelSelection } from "../../shared/custom-model-endpoint.ts";
import {
  filterComposerVisibleModelIds,
  isComposerHiddenModelId
} from "../../shared/composer-specialty-model-ids.ts";

function catalogModelIds(config: ModelConfig | null | undefined): string[] {
  return (config?.availableModels ?? [])
    .map((item) => String(item?.model || "").trim().toLowerCase())
    .filter(Boolean);
}

/** True when open-menu refresh would not change anything visible — skip setState to avoid jank. */
export function isSameVisibleModelConfig(current: ModelConfig, next: ModelConfig): boolean {
  if (String(current.model || "").trim().toLowerCase() !== String(next.model || "").trim().toLowerCase()) {
    return false;
  }
  if (String(current.reviewModel || "").trim().toLowerCase() !== String(next.reviewModel || "").trim().toLowerCase()) {
    return false;
  }
  if (String(current.provider || "").trim() !== String(next.provider || "").trim()) return false;
  if (String(current.reasoningEffort || "") !== String(next.reasoningEffort || "")) return false;
  if (String(current.optimizeFor || "") !== String(next.optimizeFor || "")) return false;
  const a = catalogModelIds(current);
  const b = catalogModelIds(next);
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return false;
  }
  return true;
}

export function mergeRefreshedModelConfig(current: ModelConfig, refreshed: ModelConfig): ModelConfig {
  const availableModels = filterComposerVisibleModelIds(refreshed.availableModels ?? []);
  const optimizeFor = current.optimizeFor ?? refreshed.optimizeFor;
  const preservedCustomModel = preserveCustomModelSelection(current.model);
  const safeCurrentModel = isComposerHiddenModelId(current.model) ? "auto" : current.model;
  let merged: ModelConfig;
  if (preservedCustomModel) {
    merged = {
      ...refreshed,
      availableModels,
      model: preservedCustomModel,
      provider: current.provider || refreshed.provider,
      reasoningEffort: current.reasoningEffort,
      ...(optimizeFor ? { optimizeFor } : {})
    };
  } else if (String(safeCurrentModel || "").trim().toLowerCase() === "auto") {
    merged = {
      ...refreshed,
      availableModels,
      model: "auto",
      reviewModel: isComposerHiddenModelId(current.reviewModel)
        ? (availableModels[0]?.model || refreshed.reviewModel)
        : (current.reviewModel || refreshed.reviewModel),
      reasoningEffort: current.reasoningEffort,
      ...(optimizeFor ? { optimizeFor } : {})
    };
  } else {
    const currentModel = availableModels.find(
      (item) => item.model.toLowerCase() === String(safeCurrentModel || "").trim().toLowerCase()
    );
    if (!currentModel) {
      merged = {
        ...refreshed,
        availableModels,
        model: "auto",
        ...(optimizeFor ? { optimizeFor } : {})
      };
    } else {
      const reviewRequested = isComposerHiddenModelId(current.reviewModel)
        ? currentModel.model
        : current.reviewModel;
      const currentReviewModel = availableModels.find(
        (item) => item.model.toLowerCase() === String(reviewRequested || "").trim().toLowerCase()
      );
      merged = {
        ...refreshed,
        availableModels,
        provider: currentModel.provider,
        model: currentModel.model,
        reviewModel: (currentReviewModel ?? currentModel).model,
        reasoningEffort: current.reasoningEffort,
        ...(optimizeFor ? { optimizeFor } : {})
      };
    }
  }
  return isSameVisibleModelConfig(current, merged) ? current : merged;
}
