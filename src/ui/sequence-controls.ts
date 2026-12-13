import {type PuzzleDefinition, type SimplifyMode} from "../domain/index.ts";
import {escapeHtml as esc} from "./helpers.ts";

type Choice<T extends string> = {id: T; label: string};
const SIMPLIFY_OPTIONS: readonly Choice<SimplifyMode>[] = [
  {id: "keep-rotations", label: "keep rotations"},
  {id: "drop-rotations", label: "drop rotations"},
];

function dropdownHtml(kind: "mirror" | "simplify", label: string, choices: readonly Choice<string>[]) {
  return `<div class="${kind}-control"${choices.length ? "" : " hidden"}>
    <button type="button" class="${kind}-btn" data-action="${kind}" aria-haspopup="listbox" aria-expanded="false" aria-pressed="false"${kind === "mirror" ? ' aria-label="Mirror sequence"' : ""}><span class="${kind}-val">${kind}</span><span aria-hidden="true"> ▾</span></button>
    <div class="${kind}-menu" role="listbox" aria-label="${label}" hidden>
      <div class="${kind}-menu-list">
        <button type="button" role="option" data-option="" aria-selected="true">off</button>
        ${choices.map(({id, label}) => `<button type="button" role="option" data-option="${esc(id)}" aria-selected="false">${esc(label)}</button>`).join("")}
      </div>
    </div>
  </div>`;
}

export function sequenceActionsHtml(puzzle: PuzzleDefinition): string {
  return `<div class="actions">
  <button type="button" data-action="invert">invert</button>
  ${dropdownHtml("mirror", "Mirror plane options", puzzle.mirrorPlanes)}
  ${dropdownHtml("simplify", "Simplify mode options", SIMPLIFY_OPTIONS)}
</div>`;
}

function bindDropdown<T extends string>(
  row: HTMLElement, kind: "mirror" | "simplify", choices: readonly Choice<T>[], select: (id: T | null) => void,
) {
  const control = row.querySelector<HTMLElement>(`.${kind}-control`)!;
  const button = control.querySelector<HTMLButtonElement>(`.${kind}-btn`)!;
  const value = button.querySelector<HTMLElement>(`.${kind}-val`)!;
  const menu = control.querySelector<HTMLElement>(`.${kind}-menu`)!;
  const options = menu.querySelectorAll<HTMLButtonElement>("[data-option]");
  const showMenu = (open: boolean) => {
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  button.onclick = () => showMenu(Boolean(menu.hidden));
  options.forEach(option => {
    option.onclick = () => {
      showMenu(false);
      button.focus();
      select(choices.find(choice => choice.id === option.dataset.option)?.id ?? null);
    };
  });

  const outside = (event: MouseEvent) => {
    if (!menu.hidden && !control.contains(event.target as Node)) showMenu(false);
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key === "Escape" && !menu.hidden) {
      showMenu(false);
      button.focus();
    }
  };
  document.addEventListener("click", outside);
  document.addEventListener("keydown", escape);

  return {
    paint(id: T | null, disabled: boolean) {
      const choice = choices.find(choice => choice.id === id);
      value.textContent = choice ? `${kind}: ${choice.label}` : kind;
      if (kind === "simplify") button.setAttribute("aria-label", value.textContent);
      button.setAttribute("aria-pressed", String(id !== null));
      button.disabled = disabled;
      if (disabled) showMenu(false);
      options.forEach(option => {
        option.setAttribute("aria-selected", String((option.dataset.option || null) === id));
      });
    },
    dispose() {
      document.removeEventListener("click", outside);
      document.removeEventListener("keydown", escape);
    },
  };
}

export function bindSequenceActions(
  row: HTMLElement,
  puzzle: PuzzleDefinition,
  actions: {invert: () => void; mirror: (plane: string | null) => void; simplify: (mode: SimplifyMode | null) => void},
) {
  const invert = row.querySelector<HTMLButtonElement>('[data-action="invert"]')!;
  const mirror = bindDropdown(row, "mirror", puzzle.mirrorPlanes, actions.mirror);
  const simplify = bindDropdown(row, "simplify", SIMPLIFY_OPTIONS, actions.simplify);
  invert.onclick = actions.invert;
  return {
    paint(state: {inverse: boolean; mirror: string | null; simplify: SimplifyMode | null; valid?: boolean}) {
      const {valid = true} = state;
      invert.setAttribute("aria-pressed", String(state.inverse));
      invert.disabled = !valid && !state.inverse;
      mirror.paint(state.mirror, !valid && !state.mirror);
      simplify.paint(state.simplify, !valid);
    },
    dispose() {
      mirror.dispose();
      simplify.dispose();
    },
  };
}

export function paintTurnStrip(
  container: HTMLElement,
  labels: readonly string[],
  cursor: number,
  scrub: ((cursor: number) => void) | null,
  {dim = false, empty = ""} = {},
) {
  container.classList.toggle("muted", dim);
  if (!labels.length) {
    container.textContent = empty;
    return;
  }
  container.replaceChildren(...labels.map((label, index) => {
    const turn = index + 1;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.ariaLabel = `Turn ${turn}: ${label}`;
    if (!scrub) {
      if (dim) button.disabled = true;
      else { button.classList.add("turn-static"); button.tabIndex = -1; }
    }
    if (turn === cursor) button.classList.add("active");
    else if (cursor > 0 && turn > cursor) button.classList.add("upcoming");
    if (scrub) button.onclick = () => scrub(turn);
    return button;
  }));
}
