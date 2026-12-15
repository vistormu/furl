import {PLAYBACK_SPEEDS, mirrorPlanesForView, type PuzzleDefinition, type SimplifyMode} from "../domain/index.ts";
import {mountDropdown} from "./dropdown.ts";

type Choice<T extends string> = {id: T; label: string};
const SIMPLIFY_OPTIONS: readonly Choice<SimplifyMode>[] = [
  {id: "keep-rotations", label: "keep rotations"},
  {id: "drop-rotations", label: "drop rotations"},
];

export function mountSpeedDropdown(button: HTMLButtonElement) {
  return mountDropdown(button, PLAYBACK_SPEEDS.map((speed, index) => ({value: String(index), label: `${speed}×`})), {
    menuClass: "speed-menu", menuLabel: "Playback speed options",
  });
}

export function sequenceActionsHtml(puzzle: PuzzleDefinition, viewId = puzzle.defaultView): string {
  return `<div class="actions">
  <button type="button" data-action="invert">invert</button>
  <div${mirrorPlanesForView(puzzle, viewId).length ? "" : " hidden"}><button type="button" class="mirror-btn" data-action="mirror" aria-label="Mirror sequence"></button></div>
  <div><button type="button" class="simplify-btn" data-action="simplify"></button></div>
</div>`;
}

function bindDropdown<T extends string>(
  row: HTMLElement, kind: "mirror" | "simplify", choices: readonly Choice<T>[], select: (id: T | null) => void,
) {
  const button = row.querySelector<HTMLButtonElement>(`.${kind}-btn`)!;
  const dropdown = mountDropdown(button, [{value: "", label: "off"}, ...choices.map(({id, label}) => ({value: id, label}))], {
    menuClass: `${kind}-menu`,
    menuLabel: kind === "mirror" ? "Mirror plane options" : "Simplify mode options",
    alignEnd: true,
    triggerLabel: choice => choice.value ? `${kind}: ${choice.label}` : kind,
  });
  dropdown.onchange = () => select(choices.find(choice => choice.id === dropdown.value)?.id ?? null);
  return {
    paint(id: T | null, disabled: boolean) {
      dropdown.value = id ?? "";
      dropdown.disabled = disabled;
      if (kind === "simplify") button.setAttribute("aria-label", button.querySelector(".dropdown-value")!.textContent!);
      button.setAttribute("aria-pressed", String(id !== null));
    },
    dispose: dropdown.dispose,
  };
}

export function bindSequenceActions(
  row: HTMLElement,
  puzzle: PuzzleDefinition,
  actions: {invert: () => void; mirror: (plane: string | null) => void; simplify: (mode: SimplifyMode | null) => void},
  viewId = puzzle.defaultView,
) {
  const invert = row.querySelector<HTMLButtonElement>('[data-action="invert"]')!;
  const mirror = bindDropdown(row, "mirror", mirrorPlanesForView(puzzle, viewId), actions.mirror);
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
