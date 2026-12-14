import {strict as assert} from 'node:assert';
import type {Locator} from 'playwright';

export async function chooseDropdown(trigger: Locator, value: string) {
  await trigger.click();
  const menu = trigger.locator('..').getByRole('listbox');
  const bounds = await menu.boundingBox(), anchor = await trigger.boundingBox();
  assert.ok(bounds && anchor);
  assert.ok(Math.abs(bounds.x - anchor.x) < 1);
  assert.ok(Math.abs(bounds.y - anchor.y - anchor.height) < 1 || Math.abs(bounds.y + bounds.height - anchor.y) < 1);
  await menu.locator('[role=option]').evaluateAll((options, value) => {
    const option = options.find(o => (o as HTMLElement).dataset.value === value) as HTMLButtonElement;
    if (!option) throw new Error(`missing option ${value}`);
  }, value);
  await menu.locator(`[data-value="${value}"]`).click();
}
