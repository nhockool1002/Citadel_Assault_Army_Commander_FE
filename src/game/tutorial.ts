import { TUTORIAL, type TutorialStep } from './data';
import { grant, type GameState } from './state';

/** The newcomer's guide: one step at a time, each paying out when its goal is met and the reward is claimed. */
export const tutorialStep = (s: GameState): TutorialStep | null => TUTORIAL[s.tutorialStep] ?? null;

export function tutorialProgress(s: GameState, step: TutorialStep): number {
  const goal = step.goal;
  const value = 'stat' in goal ? s.stats[goal.stat] ?? 0
    : 'count' in goal ? s.buildings.filter((b) => b.type === goal.count && !b.fresh).length
    : s.buildings.find((b) => b.type === goal.building && !b.fresh)?.level ?? 0;
  return Math.min(goal.target, value);
}

export const tutorialReady = (s: GameState): boolean => { const step = tutorialStep(s); return Boolean(step && tutorialProgress(s, step) >= step.goal.target); };

/** Pay out the current step and move on. Returns the step that was claimed. */
export function claimTutorial(s: GameState): TutorialStep | null {
  const step = tutorialStep(s);
  if (!step || !tutorialReady(s)) return null;
  for (const reward of step.rewards) grant(s, reward);
  s.tutorialStep++;
  return step;
}
