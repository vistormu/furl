import {getMirrorPlane, type PuzzleDefinition} from "../domain/index.ts";
import {escapeHtml as esc} from "./helpers.ts";

export function sequenceActionsHtml(puzzle: PuzzleDefinition): string {
  return `<div class="actions">
  <button type="button" data-action="invert">invert</button>
  <div class="mirror-control"${puzzle.mirrorPlanes.length ? "" : " hidden"}>
    <button type="button" class="mirror-btn" data-action="mirror" aria-label="Mirror sequence" aria-haspopup="listbox" aria-expanded="false" aria-pressed="false"><span class="mirror-val">mirror</span><span aria-hidden="true">▾</span></button>
    <div class="mirror-menu" role="listbox" aria-label="Mirror plane options" hidden>
      <div class="mirror-menu-list">
        <button type="button" role="option" data-mirror-plane="" aria-selected="true">off</button>
        ${puzzle.mirrorPlanes.map((p) => `<button type="button" role="option" data-mirror-plane="${esc(p.id)}" aria-selected="false">${esc(p.label)}</button>`).join("")}
      </div>
    </div>
  </div>
  <button type="button" data-action="simplify" aria-pressed="false">simplify</button>
</div>`;
}

export function bindSequenceActions(
  row: HTMLElement,
  puzzle: PuzzleDefinition,
  actions: {invert: () => void; mirror: (plane: string | null) => void; simplify: () => void},
) {
  const invert = row.querySelector<HTMLButtonElement>('[data-action="invert"]')!;
  const simplify = row.querySelector<HTMLButtonElement>('[data-action="simplify"]')!;
  const control = row.querySelector<HTMLElement>(".mirror-control")!;
  const button = control.querySelector<HTMLButtonElement>(".mirror-btn")!;
  const value = button.querySelector<HTMLElement>(".mirror-val")!;
  const menu = control.querySelector<HTMLElement>(".mirror-menu")!;
  const options = menu.querySelectorAll<HTMLButtonElement>("[data-mirror-plane]");
  const showMenu = (open: boolean) => {
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  invert.onclick = actions.invert;
  simplify.onclick = actions.simplify;
  button.onclick = () => showMenu(Boolean(menu.hidden));
  options.forEach(option => {
    option.onclick = () => {
      showMenu(false);
      button.focus();
      actions.mirror(option.dataset.mirrorPlane || null);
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
    paint(state: {inverse: boolean; mirror: string | null; simplified: boolean; valid?: boolean}) {
      const {inverse, mirror, simplified, valid = true} = state;
      const plane = mirror ? getMirrorPlane(puzzle, mirror) : undefined;
      value.textContent = plane ? `mirror: ${plane.label}` : "mirror";
      invert.setAttribute("aria-pressed", String(inverse));
      button.setAttribute("aria-pressed", String(mirror !== null));
      simplify.setAttribute("aria-pressed", String(simplified));
      invert.disabled = !valid && !inverse;
      button.disabled = !valid && !mirror;
      simplify.disabled = !valid;
      options.forEach(option => {
        option.setAttribute("aria-selected", String((option.dataset.mirrorPlane || null) === mirror));
      });
    },
    dispose() {
      document.removeEventListener("click", outside);
      document.removeEventListener("keydown", escape);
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
