import { DAILY_QUESTS, rewardLabel } from '../../game/data';
import { claimQuest, questProgress, questState } from '../../game/state';
import { num } from '../format';
import type { PanelDef } from './types';

export const questsPanel: PanelDef = {
  title: 'Nhiệm vụ hằng ngày',
  render({ state: s }) {
    return '<p class="hint">Làm mới lúc 00:00 mỗi ngày.</p><ul class="quests">' + DAILY_QUESTS.map((q) => {
      const progress = questProgress(s, q), status = questState(s, q);
      const action = status === 'ready' ? `<button type="button" class="primary" data-action="claim" data-quest="${q.id}">Nhận</button>`
        : status === 'claimed' ? '<span class="done">Đã nhận</span>' : `<span class="count">${num(progress)}/${num(q.target)}</span>`;
      return `<li class="${status}"><div class="q-main"><strong>${q.title}</strong><span class="reward">Thưởng: ${rewardLabel(q.reward)}</span>
        <progress max="${q.target}" value="${progress}" aria-label="${q.title}"></progress></div>${action}</li>`;
    }).join('') + '</ul>';
  },
  actions: {
    claim: (el, c) => { const quest = DAILY_QUESTS.find((q) => q.id === el.dataset.quest); if (quest && claimQuest(c.state, quest.id)) c.toast(`Nhận thưởng: ${rewardLabel(quest.reward)}`); },
  },
};
