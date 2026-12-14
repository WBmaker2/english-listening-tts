import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppStoreProvider, useAppStore } from './AppStore';
import { Toast } from '../components/Toast';
import { saveLessons } from '../lib/storage';
import { newLesson } from '../lib/utils';
import type { Lesson } from '../types';

function makeLesson(): Lesson {
  const lesson = newLesson('3과 듣기 평가');
  return {
    ...lesson,
    id: 'lesson-1',
    sentences: [
      { id: 's1', text: 'one' },
      { id: 's2', text: 'two' },
      { id: 's3', text: 'three' },
    ],
  };
}

function Probe() {
  const {
    lessons,
    toast,
    deleteLesson,
    deleteSentence,
    undoLastDelete,
  } = useAppStore();
  return (
    <div>
      <output data-testid="lessons">
        {lessons
          .map(
            (lesson) =>
              `${lesson.title} [${lesson.sentences
                .map((sentence) => sentence.text)
                .join(', ')}]`,
          )
          .join(' | ')}
      </output>
      <button type="button" onClick={() => deleteLesson('lesson-1')}>
        세트 삭제
      </button>
      <button type="button" onClick={() => deleteSentence('lesson-1', 's2')}>
        둘째 문장 삭제
      </button>
      <button type="button" onClick={undoLastDelete}>
        직접 되돌리기
      </button>
      <Toast toast={toast} />
    </div>
  );
}

function renderProbe() {
  return render(
    <AppStoreProvider>
      <Probe />
    </AppStoreProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  saveLessons([makeLesson()]);
});

describe('delete undo', () => {
  it('restores a deleted lesson from the toast action', async () => {
    const user = userEvent.setup();
    renderProbe();
    expect(screen.getByTestId('lessons')).toHaveTextContent('3과 듣기 평가');

    await user.click(screen.getByRole('button', { name: '세트 삭제' }));
    expect(screen.queryByText(/3과 듣기 평가/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '실행 취소' }));
    expect(screen.getByTestId('lessons')).toHaveTextContent('3과 듣기 평가');
    expect(screen.getByText('삭제를 되돌렸습니다.')).toBeInTheDocument();
  });

  it('restores a deleted sentence in its original position', async () => {
    const user = userEvent.setup();
    renderProbe();

    await user.click(screen.getByRole('button', { name: '둘째 문장 삭제' }));
    expect(screen.getByTestId('lessons')).toHaveTextContent('one, three');

    await user.click(screen.getByRole('button', { name: '실행 취소' }));
    expect(screen.getByTestId('lessons')).toHaveTextContent('one, two, three');
  });

  it('does not restore the same item twice', async () => {
    const user = userEvent.setup();
    renderProbe();

    await user.click(screen.getByRole('button', { name: '둘째 문장 삭제' }));
    await user.click(screen.getByRole('button', { name: '실행 취소' }));
    await user.click(screen.getByRole('button', { name: '직접 되돌리기' }));

    expect(screen.getByTestId('lessons')).toHaveTextContent('one, two, three');
  });
});
