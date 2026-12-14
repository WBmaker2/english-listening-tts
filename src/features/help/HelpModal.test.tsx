import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HelpModal } from './HelpModal';

describe('HelpModal', () => {
  it('shows shortcuts and closes with the confirm button', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<HelpModal onClose={onClose} />);

    expect(
      screen.getByRole('dialog', { name: '도움말' }),
    ).toBeInTheDocument();
    expect(screen.getByText('수업 중 단축키')).toBeInTheDocument();
    expect(screen.getByText('마지막 삭제 되돌리기 (Mac은 Cmd+Z)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '확인' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
