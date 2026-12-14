import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppStoreProvider } from '../../state/AppStore';
import { saveLessons } from '../../lib/storage';
import { newLesson } from '../../lib/utils';
import { LessonListPage } from './LessonListPage';
import type { Lesson } from '../../types';

function makeLesson(
  id: string,
  title: string,
  sentence: string,
  createdAt: string,
  updatedAt: string,
): Lesson {
  const lesson = newLesson(title);
  return {
    ...lesson,
    id,
    createdAt,
    updatedAt,
    sentences: [{ id: `${id}-s1`, text: sentence }],
  };
}

function renderList() {
  return render(
    <AppStoreProvider>
      <MemoryRouter>
        <LessonListPage />
      </MemoryRouter>
    </AppStoreProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  saveLessons([
    makeLesson(
      'spring',
      '봄 듣기',
      'I like spring.',
      '2026-12-10T00:00:00.000Z',
      '2026-12-12T00:00:00.000Z',
    ),
    makeLesson(
      'autumn',
      '가을 듣기',
      'Leaves fall.',
      '2026-12-11T00:00:00.000Z',
      '2026-12-10T00:00:00.000Z',
    ),
    makeLesson(
      'summer',
      '여름 듣기',
      'It is hot.',
      '2026-12-12T00:00:00.000Z',
      '2026-12-11T00:00:00.000Z',
    ),
  ]);
});

describe('LessonListPage', () => {
  it('filters lessons by title and sentence text', async () => {
    const user = userEvent.setup();
    renderList();
    const search = screen.getByRole('textbox', {
      name: '문장 세트 검색',
    });

    await user.type(search, 'Leaves');
    expect(screen.getByRole('heading', { name: '가을 듣기' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '봄 듣기' })).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, '없는문장');
    expect(screen.getByText('검색 결과가 없습니다')).toBeInTheDocument();
  });

  it('sorts lessons by title', async () => {
    const user = userEvent.setup();
    renderList();

    await user.selectOptions(
      screen.getByRole('combobox', { name: '문장 세트 정렬' }),
      'title',
    );

    const titles = screen
      .getAllByRole('heading', { level: 2 })
      .slice(1)
      .map((heading) => heading.textContent);
    expect(titles).toEqual(['가을 듣기', '봄 듣기', '여름 듣기']);
  });
});
