import type { CodexModel, ReasoningEffort } from "codex-relay/api-schema";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { ChatModelPickerSheet } from "./ChatModelPickerSheet";

const sheet = vi.hoisted(() => ({ onBack: undefined as (() => void) | undefined }));

vi.mock("@/components/ui/bottom-sheet", () => ({
  AppBottomSheet: ({ title, onBack }: { title: string; onBack?: () => void }) => {
    sheet.onBack = onBack;
    return <span>{title}</span>;
  },
}));

vi.mock("./AdvancedModelOptions", () => ({ AdvancedModelOptions: () => null }));
vi.mock("./PowerSelector", () => ({ PowerSelector: () => null }));

it("keeps a custom model and effort when going back from Advanced to Power", () => {
  const astra: CodexModel = {
    id: "gpt-6-astra",
    model: "gpt-6-astra",
    displayName: "GPT-6 Astra",
    description: "",
    isDefault: true,
    reasoningEffortOptions: [],
    serviceTiers: [],
    supportedReasoningEfforts: ["low", "medium", "high", "xhigh"],
  };
  const sol: CodexModel = {
    ...astra,
    id: "gpt-6.2-sol",
    model: "gpt-6.2-sol",
    displayName: "GPT-6.2 Sol",
    isDefault: false,
  };
  const onModelSelect = vi.fn<(model: string, effort?: ReasoningEffort) => void>();
  const onReasoningSelect = vi.fn<(effort: ReasoningEffort) => void>();

  const html = renderToStaticMarkup(
    <ChatModelPickerSheet
      activeModel={sol}
      models={[astra, sol]}
      onClose={() => undefined}
      onModelSelect={onModelSelect}
      onReasoningSelect={onReasoningSelect}
      onServiceTierChange={() => undefined}
      selectedModel={sol.model}
      selectedReasoningEffort="high"
      selectedServiceTier={undefined}
      visible
    />,
  );

  expect(html).toContain("Advanced");
  expect(sheet.onBack).toBeTypeOf("function");

  sheet.onBack?.();

  expect(onModelSelect).not.toHaveBeenCalled();
  expect(onReasoningSelect).not.toHaveBeenCalled();
});
