import { DAILY_QUESTS, TUTORIAL, rewardLabel } from '../../game/data';
import { claimQuest, questProgress, questState } from '../../game/state';
import { claimTutorial, tutorialProgress, tutorialStep } from '../../game/tutorial';
import { num } from '../format';
import type { PanelDef, PanelId } from './types';

export const questsPanel: PanelDef = {
  title: 'Nhiệm vụ',
  render({ state: s }) {
    const step = tutorialStep(s);
    let html = '';
    if (step) {
      const progress = tutorialProgress(s, step), ready = progress >= step.goal.target;
      html += `<h3>Hướng dẫn tân thủ · bước ${s.tutorialStep + 1}/${TUTORIAL.length}</h3><ul class="quests"><li class="${ready ? 'ready' : 'open'}"><div class="q-main"><strong>${step.title}</strong><span class="reward">${step.hint}</span><span class="reward">Thưởng: ${step.rewards.map(rewardLabel).join(', ')}</span>
        <progress max="${step.goal.target}" value="${progress}" aria-label="${step.title}"></progress></div>
        ${ready ? '<button type="button" class="primary" data-action="claim-guide">Nhận</button>' : `<button type="button" class="ghost" data-action="goto" data-panel="${step.panel}">Tới đó<small>${num(progress)}/${num(step.goal.target)}</small></button>`}</li></ul>`;
    }
    return html + '<h3>Nhiệm vụ hằng ngày</h3><p class="hint">Làm mới lúc 00:00 mỗi ngày.</p><ul class="quests">' + DAILY_QUESTS.map((q) => {
      const progress = questProgress(s, q), status = questState(s, q);
      const action = status === 'ready' ? `<button type="button" class="primary" data-action="claim" data-quest="${q.id}">Nhận</button>`
        : status === 'claimed' ? '<span class="done">Đã nhận</span>' : `<span class="count">${num(progress)}/${num(q.target)}</span>`;
      return `<li class="${status}"><div class="q-main"><strong>${q.title}</strong><span class="reward">Thưởng: ${rewardLabel(q.reward)}</span>
        <progress max="${q.target}" value="${progress}" aria-label="${q.title}"></progress></div>${action}</li>`;
    }).join('') + '</ul>';
  },
  actions: {
    claim: (el, c) => { const quest = DAILY_QUESTS.find((q) => q.id === el.dataset.quest); if (quest && claimQuest(c.state, quest.id)) c.toast(`Nhận thưởng: ${rewardLabel(quest.reward)}`); },
    'claim-guide': (_el, c) => { const step = claimTutorial(c.state); if (step) c.toast(`Nhận thưởng: ${step.rewards.map(rewardLabel).join(', ')}`); },
    goto: (el, c) => c.open(el.dataset.panel as PanelId),
  },
};
