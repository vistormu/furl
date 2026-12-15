import {strict as assert} from 'node:assert';
import type {Locator} from 'playwright';


export async function assertRaisedAction(action: Locator) {
  await action.waitFor();
  assert.equal(await action.locator('svg.action-icon[aria-hidden="true"] path').count(), 1);
  const style = await action.evaluate(e => {
    const {height, boxShadow, backgroundColor} = getComputedStyle(e);
    return {height, boxShadow, backgroundColor};
  });
  assert.equal(style.height, '28px');
  assert.match(style.boxShadow, /inset/);
  assert.notEqual(style.backgroundColor, 'rgba(0, 0, 0, 0)');
}

export const controlStyle = (item: Locator) => item.evaluate(e => {
  const {height, padding, fontFamily, fontSize, fontWeight, backgroundColor, boxShadow, borderBottomWidth} = getComputedStyle(e);
  return {height, padding, fontFamily, fontSize, fontWeight, backgroundColor, boxShadow, borderBottomWidth};
});
export async function chooseDropdown(trigger: Locator, value: string) {
  await trigger.click();
  const menu = trigger.locator('..').getByRole('listbox');
  const bounds = await menu.boundingBox(), anchor = await trigger.boundingBox();
  assert.ok(bounds && anchor);
  assert.ok(Math.abs(bounds.x - anchor.x) < 1);
  assert.ok(Math.abs(bounds.y - anchor.y - anchor.height - 4) < 1 || Math.abs(bounds.y + bounds.height - anchor.y + 4) < 1);
  await menu.locator('[role=option]').evaluateAll((options, value) => {
    const option = options.find(o => (o as HTMLElement).dataset.value === value) as HTMLButtonElement;
    if (!option) throw new Error(`missing option ${value}`);
  }, value);
  await menu.locator(`[data-value="${value}"]`).click();
}
