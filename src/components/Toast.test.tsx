import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Toast } from './Toast';

describe('Toast', () => {
  it('renders an action button and calls the callback', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(
      <Toast
        toast={{
          id: 1,
          message: '문장을 삭제했습니다.',
          kind: 'success',
          actionLabel: '실행 취소',
          onAction,
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: '실행 취소' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('does not render an action button for a normal message', () => {
    render(
      <Toast
        toast={{ id: 1, message: '저장했습니다.', kind: 'success' }}
      />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
