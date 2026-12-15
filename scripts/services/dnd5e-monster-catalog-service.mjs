import { listCharacterActors } from "../../../morelord-core/scripts/ui/actor-participation.js";
import { monsterXp } from "../domain/encounter-generator.mjs";
import { getCoreApi, resolveCoreBookLabel } from "../core/core-api.mjs";
import { isEncounterUuidAllowed, isSystemPackEnabled } from "./system-pack-access.mjs";
import {
  NO_ENABLED_MONSTERS_WARNING,
  assembleMonsterPool,
  isEncounterMonster,
  isExternalMonsterReference,
  packIdFromCompendiumUuid
} from "./encounter-monster-pool.mjs";

export {
  NO_ENABLED_MONSTERS_WARNING,
  isEncounterMonster,
  isExternalMonsterReference,
  packIdFromCompendiumUuid
};

export class Dnd5eMonsterCatalogService {
  async hydrateRosterMembers(members, monsters) {
    return Promise.all(members.map(async member=>{
      if(!isEncounterUuidAllowed(member.uuid))throw Error(`${member.name} is disabled in Configure Sources.`);
      if(monsters.some(monster=>monster.uuid===member.uuid))return member;
      const actor=await fromUuid(member.uuid);
      if(actor?.type!=='npc')throw Error(`Restore the creature source for ${member.name} before editing this roster.`);
      const cr=Number(actor.system?.details?.cr??0);
      return {...member,name:actor.name,img:actor.img,cr,xp:monsterXp({cr,xp:actor.system?.details?.xp?.value}),
        ac:Number(actor.system?.attributes?.ac?.value??0),hp:Number(actor.system?.attributes?.hp?.max??0),
        creatureType:actor.system?.details?.type?.value??'',sourceLabel:actor.pack?'Saved compendium creature':'World Actor'};
    }));
  }
  async monsterPool(sourceIds, options = {}) {
    const monsters = await this.monsters(sourceIds, options);
    return { monsters, warning: monsters.length ? null : NO_ENABLED_MONSTERS_WARNING };
  }

  async monsters(sourceIds, { includeNonHostile = false } = {}) {
    const sources = getCoreApi()?.sources;
    const world = { collection: 'world', documentName: 'Actor', getIndex: async () => sources?.getWorldActorIndex?.() ?? [] };
    const options = {
      includeNonHostile,
      getPack: id => {
        if (id === 'world') return world;
        const allowed = getCoreApi()?.sources?.getAllowedPack;
        if (typeof allowed === "function") return allowed(id);
        const pack = game.packs.get(id);
        return pack && isSystemPackEnabled(pack) ? pack : null;
      },
      isEnabled: pack => pack === world || isSystemPackEnabled(pack),
      resolveBookLabel: resolveCoreBookLabel,
      packageLabelFor: pack => {
        if (pack === world) return 'World Actors';
        const packageName = pack.metadata?.packageName ?? pack.metadata?.package ?? "";
        return game.modules?.get?.(packageName)?.title
          ?? (game.system?.id === packageName ? game.system.title : "")
          ?? game.i18n.localize(pack.metadata?.label ?? pack.title ?? pack.collection);
      }
    };
    const monsters = await assembleMonsterPool({ ...options, sourceIds });
    return monsters.filter(monster => isEncounterUuidAllowed(monster.uuid));
  }

  partyCandidates() {
    return listCharacterActors({ includePartyNpcs: true }).map(actor => ({
      name: actor.name,
      type: actor.type,
      ...(actor.type === "npc" ? { cr: Number(actor.system?.details?.cr ?? 0), xp: monsterXp({ cr: actor.system?.details?.cr, xp: actor.system?.details?.xp?.value }) } : {}),
      level: Number(actor.system?.details?.level ?? 1),
      uuid: actor.uuid,
      img: actor.img,
      hasPlayerOwner: actor.hasPlayerOwner
    })).sort((left, right) => left.name.localeCompare(right.name));
  }
}
