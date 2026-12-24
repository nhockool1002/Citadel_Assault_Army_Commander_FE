import { ApiError, type GameApi, type Session } from '../api';
import { validateLogin, validateRegister } from '../api/validate';
import './auth.css';

type Mode = 'login' | 'register';
interface Field { name: string; label: string; type: string; autocomplete: string; hint?: string; optional?: boolean }

const FIELDS: Record<Mode, Field[]> = {
  login: [
    { name: 'login', label: 'Tên đăng nhập hoặc email', type: 'text', autocomplete: 'username' },
    { name: 'password', label: 'Mật khẩu', type: 'password', autocomplete: 'current-password' },
  ],
  register: [
    { name: 'username', label: 'Tên đăng nhập', type: 'text', autocomplete: 'username', hint: '3–20 ký tự: chữ không dấu, số, gạch dưới.' },
    { name: 'email', label: 'Email', type: 'email', autocomplete: 'email', hint: 'Dùng khi quên mật khẩu.' },
    { name: 'password', label: 'Mật khẩu', type: 'password', autocomplete: 'new-password', hint: '6–64 ký tự.' },
    { name: 'displayName', label: 'Tên hiển thị', type: 'text', autocomplete: 'nickname', hint: 'Bỏ trống thì dùng tên đăng nhập.', optional: true },
  ],
};

/**
 * The sign-in screen, shown before the city when nobody is signed in on this device.
 * Resolves with the session once the player has signed in or registered.
 */
export function showAuth(api: GameApi): Promise<Session> {
  return new Promise((resolve) => {
    const root = document.createElement('main');
    root.id = 'auth';
    document.body.append(root);
    let mode: Mode = 'login', busy = false;
    const values: Record<string, string> = {};

    const draw = (errors: Record<string, string | undefined> = {}, failure = '') => {
      const first = Object.keys(errors).find((k) => errors[k]);
      root.innerHTML = `<form novalidate>
        <h1>Công Thành<small>Thống Lĩnh Quân Đội</small></h1>
        <div class="tabs" role="tablist"><button type="button" role="tab" data-mode="login" aria-selected="${mode === 'login'}">Đăng nhập</button><button type="button" role="tab" data-mode="register" aria-selected="${mode === 'register'}">Đăng ký</button></div>
        ${failure ? `<p class="failure" role="alert">${failure}</p>` : ''}
        ${FIELDS[mode].map((f) => `<label>${f.label}${f.optional ? ' <i>(không bắt buộc)</i>' : ''}
          <input name="${f.name}" type="${f.type}" autocomplete="${f.autocomplete}" autocapitalize="none" autocorrect="off" spellcheck="false" value="${(f.type === 'password' ? '' : values[f.name] ?? '').replace(/"/g, '&quot;')}" ${errors[f.name] ? `aria-invalid="true" aria-describedby="err-${f.name}"` : ''}>
          ${errors[f.name] ? `<span class="error" id="err-${f.name}">${errors[f.name]}</span>` : f.hint ? `<span class="hint">${f.hint}</span>` : ''}</label>`).join('')}
        <button type="submit" class="primary" ${busy ? 'disabled' : ''}>${busy ? 'Đang xử lý…' : mode === 'login' ? 'Vào thành' : 'Tạo tài khoản'}</button>
        <div class="others"><span>Hoặc</span><button type="button" disabled>Google · sắp có</button><button type="button" disabled>Apple · sắp có</button></div>
      </form>`;
      (root.querySelector<HTMLInputElement>(first ? `input[name="${first}"]` : 'input'))?.focus();
    };

    root.addEventListener('input', (e) => { const el = e.target as HTMLInputElement; if (el.name) values[el.name] = el.value; });
    root.addEventListener('click', (e) => {
      const tab = (e.target as HTMLElement).closest<HTMLElement>('[data-mode]');
      if (tab && !busy && tab.dataset.mode !== mode) { mode = tab.dataset.mode as Mode; draw(); }
    });
    root.addEventListener('submit', (e) => {
      e.preventDefault();
      if (busy) return;
      const get = (name: string) => values[name] ?? '';
      const register = { username: get('username').trim(), email: get('email').trim(), password: get('password'), displayName: get('displayName').trim() || undefined };
      const login = { login: get('login').trim(), password: get('password') };
      const errors: Record<string, string | undefined> = mode === 'login' ? validateLogin(login) : validateRegister(register);
      if (Object.values(errors).some(Boolean)) { values.password = ''; draw(errors); return; }
      busy = true; draw();
      (mode === 'login' ? api.login(login) : api.register(register)).then(
        (session) => { root.remove(); resolve(session); },
        (error: unknown) => {
          busy = false; values.password = '';
          const code = error instanceof ApiError ? error.code : '', message = error instanceof ApiError ? error.message : 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
          // Point at the field the server objected to, when there is one.
          draw(code.endsWith('USERNAME_TAKEN') ? { username: message } : code.endsWith('EMAIL_TAKEN') ? { email: message } : {}, /TAKEN$/.test(code) ? '' : message);
        });
    });
    draw();
  });
}
