import {createMonsterCard} from '../../../morelord-core/scripts/ui/monster-card.js';
import {actorSourceOrigin} from '../../../morelord-core/scripts/ui/actor-identity.js';

export const creatureSourceLabel = member => [actorSourceOrigin(member), member.sourceLabel ?? member.packLabel ?? member.sourceId ?? 'Saved creature'].filter(Boolean).join(' · ');

/** Shared read-only roster preview for saved cards and the saved encounter editor. */
export function encounterCreatureCard(member,{quantity=member.count,showDetails=false,actions=[]}={}) {
  const open=document.createElement('button');open.type='button';open.className='ml-icon-button';
  open.dataset.morelordAction='open-encounter-actor';open.dataset.uuid=member.uuid;
  open.title=`Open ${member.name} Actor sheet · ${creatureSourceLabel(member)}`;open.setAttribute('aria-label',open.title);
  open.innerHTML='<i class="fa-solid fa-arrow-up-right-from-square"></i>';
  const card=createMonsterCard(member,{quantity,showDetails,showOrigin:true,actions:[...actions,open]});
  card.classList.add('ml-encounters-simple-monster-card');return card;
}
