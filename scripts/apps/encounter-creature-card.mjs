import {createMonsterCard} from '../../../morelord-core/scripts/ui/monster-card.js';

/** Shared read-only roster preview for saved cards and the saved encounter editor. */
export function encounterCreatureCard(member,{quantity=member.count,showDetails=false,actions=[]}={}) {
  const open=document.createElement('button');open.type='button';open.className='ml-icon-button';
  open.dataset.morelordAction='open-encounter-actor';open.dataset.uuid=member.uuid;
  open.title=`Open ${member.name} Actor sheet`;open.setAttribute('aria-label',open.title);
  open.innerHTML='<i class="fa-solid fa-arrow-up-right-from-square"></i>';
  const card=createMonsterCard(member,{quantity,showDetails,actions:[...actions,open]});
  card.classList.add('ml-encounters-simple-monster-card');return card;
}
