export type DropdownChoice = {value: string; label: string};
type DropdownOptions = {
  menuClass?: string;
  menuLabel?: string;
  alignEnd?: boolean;
  triggerLabel?: (choice: DropdownChoice) => string;
};
let nextId = 0;

/** A labelled button with an anchored, keyboard navigable single-choice list. */
export function mountDropdown(
  button: HTMLButtonElement,
  choices: readonly DropdownChoice[],
  {menuClass = '', menuLabel, alignEnd = false, triggerLabel = choice => choice.label}: DropdownOptions = {},
) {
  const control = document.createElement('span');
  control.className = alignEnd ? 'dropdown dropdown-end' : 'dropdown';
  button.before(control);
  control.append(button);
  button.type = 'button';
  button.classList.add('select');
  const label = document.createElement('span'), caret = document.createElement('span');
  label.className = 'dropdown-value';
  caret.className = 'dropdown-caret';
  caret.textContent = '▾'; caret.setAttribute('aria-hidden', 'true');
  button.replaceChildren(label, caret);
  const menu = document.createElement('div');
  menu.className = `dropdown-menu ${menuClass}`.trim(); menu.hidden = true;
  const list = document.createElement('div');
  list.className = 'dropdown-list';
  menu.append(list);
  menu.id = `dropdown-${++nextId}`;
  menu.setAttribute('role', 'listbox');
  const associatedLabels = [...(button.labels ?? [])];
  const labelIds = associatedLabels.map((element, index) => {
    element.id ||= `${menu.id}-label-${index}`;
    return element.id;
  });
  if (labelIds.length) {
    label.id = `${menu.id}-value`;
    button.setAttribute('aria-labelledby', [...labelIds, label.id].join(' '));
    menu.setAttribute('aria-label', associatedLabels.map(element => element.textContent?.trim()).join(' ') + ' options');
  } else menu.setAttribute('aria-label', menuLabel ?? button.getAttribute('aria-label') ?? 'options');
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-controls', menu.id);
  button.setAttribute('aria-expanded', 'false');
  control.append(menu);
  let value = choices[0]?.value ?? '', active = 0, disposed = false;
  const options = choices.map(choice => {
    const option = document.createElement('button');
    option.type = 'button'; option.tabIndex = -1;
    option.setAttribute('role', 'option'); option.dataset.value = choice.value;
    option.textContent = choice.label;
    list.append(option);
    option.onclick = () => { if (!button.disabled) { api.value = choice.value; close(true); api.onchange?.(); } };
    return option;
  });
  function close(focus = false) {
    menu.hidden = true; button.setAttribute('aria-expanded', 'false');
    if (focus) button.focus();
  }
  function focusOption() { options[active]?.focus(); }
  function open() {
    if (disposed || button.disabled || !choices.length) return;
    active = Math.max(0, choices.findIndex(c => c.value === value));
    menu.hidden = false; button.setAttribute('aria-expanded', 'true');
    positionDropdown(control, menu);
    focusOption();
  }
  button.onclick = () => menu.hidden ? open() : close();
  const keydown = (event: KeyboardEvent) => {
    if (!control.contains(event.target as Node)) return;
    if (event.key === 'Escape' && !menu.hidden) { event.preventDefault(); close(true); return; }
    if (event.key === 'Tab') { close(); return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (menu.hidden) open();
      else { active = (active + (event.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length; focusOption(); }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (menu.hidden) open(); else options[active]?.click();
    }
  };
  const outside = (event: MouseEvent) => { if (!control.contains(event.target as Node)) close(); };
  document.addEventListener('click', outside);
  document.addEventListener('keydown', keydown);
  const api = {
    element: control,
    get value() { return value; },
    set value(next: string) {
      button.value = next;
      value = choices.some(c => c.value === next) ? next : '';
      const choice = choices.find(c => c.value === value);
      label.textContent = choice ? triggerLabel(choice) : '';
      label.title = label.textContent;
      options.forEach((option, i) => option.setAttribute('aria-selected', String(choices[i]!.value === value)));
    },
    get disabled() { return button.disabled; },
    set disabled(next: boolean) { button.disabled = next; if (next) close(); },
    onchange: undefined as (() => void) | undefined,
    dispose() {
      disposed = true; close(); button.onclick = null;
      options.forEach(option => option.onclick = null);
      document.removeEventListener('click', outside);
      document.removeEventListener('keydown', keydown);
    },
  };
  api.value = value;
  return api;
}

export function positionDropdown(control: HTMLElement, menu: HTMLElement) {
  const rect = control.getBoundingClientRect();
  const room = control.classList.contains('dropdown-end') ? rect.right : document.documentElement.clientWidth - rect.left;
  menu.style.setProperty('--dropdown-room', `${room - 8}px`);
  const below = window.innerHeight - rect.bottom;
  menu.style.maxHeight = '';
  const upward = below < menu.scrollHeight + 4 && rect.top > below;
  control.classList.toggle('dropdown-up', upward);
  menu.style.maxHeight = `${Math.max(28, Math.min(220, (upward ? rect.top : below) - 4))}px`;
}
