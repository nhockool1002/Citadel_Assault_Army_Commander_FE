import { start } from './modern';

void start().catch((error: unknown) => {
  const boot = document.getElementById('boot');
  if (boot) boot.textContent = `Không khởi động được: ${error instanceof Error ? error.message : String(error)}`;
});
