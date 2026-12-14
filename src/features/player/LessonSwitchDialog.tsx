import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../state/AppStore';
import { formatDateTime, lessonDisplayTitle } from '../../lib/utils';
import { Icon } from '../../components/icons';
import { Modal } from '../../components/Modal';

export function LessonSwitchDialog({
  currentLessonId,
  onClose,
}: {
  currentLessonId: string;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { lessons } = useAppStore();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return [...lessons]
      .filter((lesson) => {
        if (!term) return true;
        return [lesson.title, lesson.description ?? '']
          .join('\n')
          .toLowerCase()
          .includes(term);
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      );
  }, [lessons, query]);

  const selectLesson = (lessonId: string) => {
    onClose();
    if (lessonId !== currentLessonId) {
      navigate(`/lesson/${lessonId}/play`);
    }
  };

  return (
    <Modal
      title="다른 세트"
      eyebrow="Switch lesson"
      size="md"
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          닫기
        </button>
      }
    >
      <div className="lesson-switch">
        <label className="search-field">
          <Icon name="search" size={18} />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="세트 제목으로 검색"
            aria-label="전환할 문장 세트 검색"
          />
          {query ? (
            <button
              type="button"
              className="search-clear"
              onClick={() => setQuery('')}
              aria-label="검색어 지우기"
            >
              <Icon name="x" size={15} />
            </button>
          ) : null}
        </label>

        {filtered.length === 0 ? (
          <p className="lesson-switch-empty">검색 결과가 없습니다.</p>
        ) : (
          <ul className="lesson-switch-list">
            {filtered.map((lesson) => {
              const isCurrent = lesson.id === currentLessonId;
              const sentenceCount = lesson.sentences.filter(
                (sentence) => sentence.text.trim() || sentence.speakText?.trim(),
              ).length;
              return (
                <li key={lesson.id}>
                  <button
                    type="button"
                    className={`lesson-switch-item ${isCurrent ? 'is-current' : ''}`}
                    onClick={() => selectLesson(lesson.id)}
                    aria-current={isCurrent ? 'true' : undefined}
                  >
                    <span className="lesson-switch-main">
                      <strong>{lessonDisplayTitle(lesson)}</strong>
                      <small>
                        {sentenceCount}문장 · {formatDateTime(lesson.updatedAt)}
                      </small>
                    </span>
                    {isCurrent ? (
                      <span className="lesson-switch-current">재생 중</span>
                    ) : (
                      <Icon name="play" size={18} />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
