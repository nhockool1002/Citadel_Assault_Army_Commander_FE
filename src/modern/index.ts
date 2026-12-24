import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/700.css';
import './modern.css';
import { playMatch } from './game';
import { showMenu } from './menu';

/** The whole program: menu, battle, back to the menu. */
export async function start(): Promise<void> {
  const canvas = document.getElementById('view') as HTMLCanvasElement, root = document.getElementById('rts')!;
  document.getElementById('boot')?.remove();
  for (;;) {
    const { setup, me, fog, resume } = await showMenu(root);
    await playMatch(root, canvas, setup, me, fog, resume);
    canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
  }
}
