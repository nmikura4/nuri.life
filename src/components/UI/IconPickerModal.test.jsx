// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import GlassCard from './GlassCard';
import IconPickerModal from './IconPickerModal';

afterEach(cleanup);

function SettingsCard() {
  const [open, setOpen] = useState(false);
  return (
    <GlassCard>
      <button type="button" onClick={() => setOpen(true)}>Open icon picker</button>
      {open && <IconPickerModal isOpen title="Category icon" onClose={() => setOpen(false)} />}
    </GlassCard>
  );
}

it('opens the picker in body and returns focus to its trigger on Escape', () => {
  render(<SettingsCard />);
  const trigger = screen.getByRole('button', { name: 'Open icon picker' });
  trigger.focus();
  fireEvent.click(trigger);

  const dialog = screen.getByRole('dialog', { name: 'Category icon' });
  expect(dialog.parentElement).toBe(document.body);
  expect(document.activeElement).toBe(dialog);

  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});
