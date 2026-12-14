import { useEffect, useRef, useState } from 'react';
import type { Lesson } from '../../types';
import { formatDateTime, lessonDisplayTitle, truncate } from '../../lib/utils';
import { Icon } from '../../components/icons';

type LessonCardProps = {
  lesson: Lesson;
  onPlay: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onExport: () => void;
  onDelete: () => void;
};

function voiceLabel(lesson: Lesson): string {
  if (lesson.settings.dialogueMode) return '남·여 대화';
  const voiceId = lesson.settings.voiceId;
  if (voiceId?.startsWith('gemini:')) return 'Gemini 음성';
  if (voiceId?.startsWith('browser:')) return '브라우저 음성';
  return '자동 선택';
}

export function LessonCard({
  lesson,
  onPlay,
  onEdit,
  onDuplicate,
  onExport,
  onDelete,
}: LessonCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const sentenceCount = lesson.sentences.filter(
    (sentence) => sentence.text.trim() || sentence.speakText?.trim(),
  ).length;

  return (
    <article className="lesson-card">
      <div className="lesson-card-top">
        <span className="lesson-kicker">{voiceLabel(lesson)}</span>
        <div className="card-menu" ref={menuRef}>
          <button
            type="button"
            className="icon-button subtle"
            aria-label={`${lesson.title} 메뉴`}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <Icon name="menu" />
          </button>
          {menuOpen ? (
            <div className="menu-popover" role="menu">
              <button type="button" role="menuitem" onClick={onDuplicate}>
                <Icon name="copy" size={17} />
                복제
              </button>
              <button type="button" role="menuitem" onClick={onExport}>
                <Icon name="download" size={17} />
                JSON 내보내기
              </button>
              <button
                type="button"
                role="menuitem"
                className="danger"
                onClick={onDelete}
              >
                <Icon name="trash" size={17} />
                삭제
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <h2 className="lesson-title">{lessonDisplayTitle(lesson)}</h2>
      <p className="lesson-description">
        {lesson.description?.trim()
          ? truncate(lesson.description, 90)
          : lesson.sentences[0]?.text
            ? truncate(lesson.sentences[0].text, 90)
            : '문장을 추가해 주세요.'}
      </p>

      <div className="lesson-meta">
        <span>{sentenceCount}문장</span>
        <span aria-hidden="true">·</span>
        <span>{formatDateTime(lesson.updatedAt)}</span>
      </div>

      <div className="lesson-card-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={onPlay}
          disabled={sentenceCount === 0}
        >
          <Icon name="play" size={17} />
          수업 모드
        </button>
        <button type="button" className="btn btn-secondary" onClick={onEdit}>
          <Icon name="edit" size={17} />
          편집
        </button>
      </div>
    </article>
  );
}
