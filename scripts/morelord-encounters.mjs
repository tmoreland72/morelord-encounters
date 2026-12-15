import { openMassCombat } from './apps/mass-combat-dialog.mjs';
import { registerMassCombatHooks } from './services/mass-combat-service.mjs';
import {
  configureEncounter,
  adjustRosterNpcFromButton,
  placeMonstersFromButton,
  deleteSavedEncounterFromButton,
  editSavedEncounterFromButton,
  rerollCreatureFromButton,
  saveEncounterDefaultsFromButton,
  saveEncounterFromButton,
  showEncounterLearnMore,
  updateCustomEncounterFilter,
  updateCustomEncounterFromButton,
  updateEncounterSourcePanels,
  updateGuidedEncounterFromInput,
  handleEncounterPlanAction,
  refreshEncounterPlanQueueControls
} from "./apps/encounter-builder-dialog.mjs";
import { publishEncounterApi } from "./core/module-api.mjs";
import { addMorelordTool } from "./core/scene-tool.mjs";
import { registerSettings } from "./core/settings.mjs";
import { MODULE_ID, PRODUCT_SLUG } from "./domain/constants.mjs";
import { CoreAccessService } from "./services/core-access-service.mjs";
import { refreshOpenEncounterLists } from "./apps/encounter-builder-dialog.mjs";
import { registerConfigureSourcesRefresh, isEncounterUuidAllowed } from "./services/system-pack-access.mjs";

Hooks.once("init", () => {
  registerSettings();
  registerConfigureSourcesRefresh(globalThis.Hooks, refreshOpenEncounterLists);
});
for(const hook of ['createCombat','updateCombat','deleteCombat','createCombatant','deleteCombatant','canvasReady'])Hooks.on(hook,refreshEncounterPlanQueueControls);

document.addEventListener("click", event => {
  const generate = event.target.closest?.('#morelord-encounters-configure [data-action="generate"]');
  if (generate && generate.closest('.application')?.querySelector('[name="encounterMode"][value="mass"]:checked')) {
    event.preventDefault(); event.stopImmediatePropagation();
    void openMassCombat().catch(error => ui.notifications.error(error.message));
    return;
  }
  const encounter = event.target.closest?.(".ml-encounters-option");
  if (encounter && !event.target.closest("button, a")) {
    const radio = encounter.querySelector("[name='encounterOption'], [name='savedEncounterId']");
    if (radio) {
      radio.checked = true;
      radio.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  const target = event.target.closest?.("[data-morelord-action]");
  const customTarget = event.target.closest?.("[data-custom-action]");
  if (customTarget) {
    event.preventDefault();
    event.stopPropagation();
    void Promise.resolve().then(()=>updateCustomEncounterFromButton(customTarget)).catch(error => {
      console.error(`${MODULE_ID} | Could not update custom encounter`, error);
      ui.notifications.error(error.message);
    });
    return;
  }
  if (!target) return;
  if (target.dataset.morelordAction === 'adjust-roster-npc') {
    event.preventDefault();event.stopPropagation();
    void adjustRosterNpcFromButton(target).catch(error=>ui.notifications.error(error.message));return;
  }
  if(target.dataset.morelordAction==='edit-saved-encounter'){
    event.preventDefault();event.stopPropagation();
    try{editSavedEncounterFromButton(target);}catch(error){ui.notifications.error(error.message);}return;
  }
  if(target.dataset.morelordAction?.startsWith('plan-')){
    event.preventDefault();event.stopPropagation();
    void handleEncounterPlanAction(target).catch(error=>ui.notifications.error(error.message));return;
  }
  if (target.dataset.morelordAction === "place-encounter-monsters") {
    event.preventDefault();
    event.stopPropagation();
    void placeMonstersFromButton(target).catch(error => ui.notifications.error(error.message));
    return;
  }
  if (target.dataset.morelordAction === "select-encounter-checkboxes") {
    event.preventDefault();
    event.stopPropagation();
    const form = target.closest(".ml-encounters-source-form");
    for (const checkbox of form?.querySelectorAll('input[type="checkbox"]:not(:disabled)') ?? []) {
      if (checkbox.name !== target.dataset.selectionGroup) continue;
      checkbox.checked = target.dataset.checked === "true";
      checkbox.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return;
  }
  if (target.dataset.morelordAction === 'delete-saved-encounter') {
    event.preventDefault();event.stopPropagation();
    void deleteSavedEncounterFromButton(target).catch(error=>ui.notifications.error(error.message));
    return;
  }
  if (target.dataset.morelordAction === "save-encounter") {
    event.preventDefault();
    event.stopPropagation();
    void saveEncounterFromButton(target).catch(error => {
      console.error(`${MODULE_ID} | Could not save encounter`, error);
      ui.notifications.error(error.message);
    });
  }
  if (target.dataset.morelordAction === "save-encounter-defaults") {
    event.preventDefault();
    event.stopPropagation();
    void saveEncounterDefaultsFromButton(target).catch(error => {
      console.error(`${MODULE_ID} | Could not save encounter defaults`, error);
      ui.notifications.error(error.message);
    });
  }
  if (target.dataset.morelordAction === "learn-more-encounters") {
    event.preventDefault();
    event.stopPropagation();
    void showEncounterLearnMore().catch(error => {
      console.error(`${MODULE_ID} | Could not show encounter explanation`, error);
      ui.notifications.error(error.message);
    });
  }
  if (target.dataset.morelordAction === "open-monster-compendium") {
    event.preventDefault();
    event.stopPropagation();
    const pack = game.packs.get(target.dataset.packId);
    if (!pack) return ui.notifications.warn("That monster compendium is no longer available.");
    pack.render(true);
  }
  if (target.dataset.morelordAction === "reroll-generated-creature") {
    event.preventDefault();
    event.stopPropagation();
    try { rerollCreatureFromButton(target); }
    catch (error) {
      console.error(`${MODULE_ID} | Could not regenerate creature`, error);
      ui.notifications.error(error.message);
    }
  }
  if (target.dataset.morelordAction === "open-encounter-actor") {
    event.preventDefault();
    event.stopPropagation();
    if (!isEncounterUuidAllowed(target.dataset.uuid)) return ui.notifications.warn("This creature is disabled in Configure Sources.");
    void fromUuid(target.dataset.uuid).then(actor => actor?.sheet?.render(true));
  }
}, true);

document.addEventListener("change", event => {
  const selector = event.target.closest?.("[name='encounterSource'], [name='encounterMode'], [name='savedEncounterId']");
  if (!selector) return;
  const form = selector.closest(".ml-encounters-source-form");
  if (!form) return;
  updateEncounterSourcePanels(form);
}, true);

document.addEventListener("input", event => {
  const guidedField = event.target.closest?.("[data-guided-field]");
  if (guidedField) updateGuidedEncounterFromInput(guidedField);
  const customFilter = event.target.closest?.("[data-custom-filter]");
  if (customFilter) updateCustomEncounterFilter(customFilter);
}, true);

document.addEventListener("keydown", event => {
  const monster = event.target.closest?.(":is(.ml-encounters-browser-monster, .ml-encounters-custom-member)[role='button']");
  if (!monster || event.target.closest?.("button") || !["Enter", " "].includes(event.key)) return;
  event.preventDefault();
  monster.click();
}, true);

document.addEventListener("dragstart", event => {
  const target = event.target.closest?.("[data-morelord-drag-actor]");
  if (!target || !event.dataTransfer) return;
  const payload = JSON.stringify({ type: "Actor", uuid: target.dataset.morelordDragActor });
  event.dataTransfer.effectAllowed = "copy";
  event.dataTransfer.setData("text/plain", payload);
  event.dataTransfer.setData("application/json", payload);
}, true);

addMorelordTool({
  id: "morelord-encounters",
  title: "Morelord Encounters",
  icon: "fa-solid fa-hydra",
  order: 20,
  visible: () => game.user.isGM,
  onClick: () => configureEncounter()
});

Hooks.once("ready", async () => {
  publishEncounterApi(configureEncounter);
  registerMassCombatHooks();
  globalThis.MorelordCore?.telemetry?.windows(MODULE_ID, {
    "morelord-encounters-configure": "builder.opened", "morelord-encounters-custom": "custom.opened",
    "morelord-encounters-generated": "generated.opened", "morelord-encounters-roster": "roster.opened"
  });
  const coreAccess = new CoreAccessService();
  await coreAccess.api?.refresh?.(PRODUCT_SLUG, { quiet: true });
  console.info(`${MODULE_ID} | Ready for Foundry v14 · ${coreAccess.tier}`);
});
