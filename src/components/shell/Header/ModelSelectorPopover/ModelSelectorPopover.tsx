import {
  Input,
  type MenuCheckedValueChangeData,
  type MenuCheckedValueChangeEvent,
  MenuGroup,
  MenuGroupHeader,
  MenuList,
  MessageBar,
  MessageBarBody,
} from "@fluentui/react-components";
import { SearchRegular } from "@fluentui/react-icons";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCliLock } from "../../../../hooks/useCliLock";
import { type ComputeChoice, useModelStore } from "../../../../stores/modelStore";
import {
  emptyPickerText,
  groupPickerModels,
  isModelLoaded,
  type PickerActionId,
  pickerActionsOf,
  selectedModelOf,
} from "../../../../utils/modelPicker";
import { selectedRamOf } from "../../../../utils/modelRam";
import { Meta } from "../../../ui/Typography/Typography";
import { ModelPickerRow } from "../ModelPicker/ModelPickerRow/ModelPickerRow";
import { ModelPickerShell } from "../ModelPicker/ModelPickerShell/ModelPickerShell";
import { SelectedModelPanel } from "./SelectedModelPanel/SelectedModelPanel";
import "./ModelSelectorPopover.css";
import { useRamSnapshot } from "./useRamSnapshot";

/** The name of the list's single radio group. Picking a row checks it. */
const MODEL_GROUP = "model";

interface ModelSelectorPopoverProps {
  /** Model name, or a LOADING_* key, while an action is in progress. */
  loading: string | null;
  error: string | null;
  /** Loads the model with the store's compute target. */
  onSelect: (name: string) => void;
  /** Reloads the loaded model with the store's compute target. */
  onReload: (name: string) => void;
  /** Remembers the compute target for the next Load or Reload. Loads nothing. */
  onComputeChange: (next: ComputeChoice) => void;
  onUnload: () => void;
}

/**
 * Model switcher shown inside the header's Popover. The left column is the selected model with its compute target
 * and actions; the right column lists the models. A click only selects a row. Actions and their state come from the
 * header (`useModelLoader`); this component holds the selection and the filter and lays them out.
 */
export default function ModelSelectorPopover({
  loading,
  error,
  onSelect,
  onReload,
  onComputeChange,
  onUnload,
}: ModelSelectorPopoverProps) {
  const navigate = useNavigate();
  const models = useModelStore((s) => s.models);
  // Without the GenieX CLI the models are listed but cannot be loaded.
  const cliLock = useCliLock();
  const serverStatus = useModelStore((s) => s.serverStatus);
  const activeModelId = useModelStore((s) => s.activeModelId);
  const loadedCompute = useModelStore((s) => s.loadedCompute);
  const selectorOpen = useModelStore((s) => s.selectorOpen);
  const setSelectorOpen = useModelStore((s) => s.setSelectorOpen);
  const compute = useModelStore((s) => s.compute);

  const [query, setQuery] = useState("");
  const [pickedName, setPickedName] = useState<string | null>(null);

  // Each opening starts with no filter, and with the active model selected again.
  useEffect(() => {
    if (selectorOpen) {
      setQuery("");
      setPickedName(null);
    }
  }, [selectorOpen]);

  const ramSnapshot = useRamSnapshot(selectorOpen);
  const loadedNames = serverStatus.models;
  const groups = useMemo(
    () => groupPickerModels(models, loadedNames, query),
    [models, loadedNames, query],
  );
  const selected = selectedModelOf({
    models,
    pickedName,
    activeName: activeModelId,
    loadedNames,
  });
  const selectedLoaded = selected !== null && isModelLoaded(selected, loadedNames);
  const busy = loading !== null;
  const cliLocked = cliLock !== null;
  const rowsLocked = busy || cliLocked;
  const hasRows = groups.loaded.length + groups.installed.length > 0;
  const emptyText = emptyPickerText(query, cliLocked);

  const actions = pickerActionsOf({
    selected: selected === null ? null : { loaded: selectedLoaded },
    loadedCompute,
    compute,
    anyLoaded: loadedNames.length > 0,
  });
  const ram = selected ? selectedRamOf(ramSnapshot, selected, selectedLoaded) : null;

  /** A click or Enter on a row only selects it. */
  const handlePick = (_: MenuCheckedValueChangeEvent, data: MenuCheckedValueChangeData) => {
    if (data.name !== MODEL_GROUP) return;
    const next = data.checkedItems[0];
    if (next !== undefined) setPickedName(next);
  };

  const runAction = (id: PickerActionId) => {
    if (id === "unload") {
      onUnload();
    } else if (selected) {
      if (id === "load") onSelect(selected.name);
      else onReload(selected.name);
    }
  };

  const manageModels = () => {
    setSelectorOpen(false);
    navigate("/models/local");
  };

  const notices = (
    <>
      {error && (
        <MessageBar intent="error">
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      )}
      {cliLock && (
        <MessageBar intent="warning">
          <MessageBarBody>{cliLock}</MessageBarBody>
        </MessageBar>
      )}
    </>
  );

  const list = (
    <>
      <Input
        autoFocus
        placeholder="Filter installed models..."
        aria-label="Filter installed models"
        value={query}
        onChange={(_, data) => setQuery(data.value)}
        contentBefore={<SearchRegular />}
      />
      {/* A fixed height, so the list keeps its size whatever the filter shows. */}
      <div className="model-selector__scroll">
        <MenuList
          className="model-selector__menu"
          aria-label="Installed models"
          hasCheckmarks
          checkedValues={{ [MODEL_GROUP]: selected ? [selected.name] : [] }}
          onCheckedValueChange={handlePick}
        >
          {groups.loaded.length > 0 && (
            <MenuGroup>
              <MenuGroupHeader>Loaded</MenuGroupHeader>
              {groups.loaded.map((model) => (
                <ModelPickerRow key={model.name} model={model} disabled={rowsLocked} />
              ))}
            </MenuGroup>
          )}
          {groups.installed.length > 0 && (
            <MenuGroup>
              <MenuGroupHeader>{`Installed · ${groups.installed.length}`}</MenuGroupHeader>
              {groups.installed.map((model) => (
                <ModelPickerRow key={model.name} model={model} disabled={rowsLocked} />
              ))}
            </MenuGroup>
          )}
        </MenuList>
        {!hasRows && emptyText && <Meta className="model-selector__empty">{emptyText}</Meta>}
      </div>
    </>
  );

  return (
    <ModelPickerShell
      label="Switch active model"
      notices={notices}
      details={
        <SelectedModelPanel
          model={selected}
          loaded={selectedLoaded}
          loadedCompute={loadedCompute}
          compute={compute}
          ram={ram}
          actions={actions}
          busy={busy}
          cliLocked={cliLocked}
          onAction={runAction}
          onComputeChange={onComputeChange}
          onManageModels={manageModels}
        />
      }
      list={list}
    />
  );
}
