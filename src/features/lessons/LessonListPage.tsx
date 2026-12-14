import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Lesson, LessonSort } from '../../types';
import { APP_VERSION } from '../../types';
import { useAppStore } from '../../state/AppStore';
import { lessonDisplayTitle } from '../../lib/utils';
import { AppHeader } from '../../components/AppHeader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Icon } from '../../components/icons';
import { ImportDialog } from './ImportDialog';
import { LessonCard } from './LessonCard';

export function LessonListPage() {
  const navigate = useNavigate();
  const {
    lessons,
    createLesson,
    createSampleLesson,
    duplicateLesson,
    deleteLesson,
    exportLessons,
    saveStatus,
    preferences,
    updatePreferences,
    setSettingsOpen,
  } = useAppStore();
  const [deleteTarget, setDeleteTarget] = useState<Lesson | null>(null);
  const [importTarget, setImportTarget] = useState<File | null>(null);
  const [query, setQuery] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sort = preferences.lessonSort;

  const sortedLessons = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = term
      ? lessons.filter((lesson) => {
          const haystack = [
            lesson.title,
            lesson.description ?? '',
            ...lesson.sentences.flatMap((sentence) => [
              sentence.text,
              sentence.translation ?? '',
            ]),
          ]
            .join('\n')
            .toLowerCase();
          return haystack.includes(term);
        })
      : lessons;

    return [...filtered].sort((a, b) => {
      if (sort === 'title') {
        return lessonDisplayTitle(a).localeCompare(
          lessonDisplayTitle(b),
          'ko',
        );
      }
      if (sort === 'created') {
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [lessons, query, sort]);

  const totalSentences = lessons.reduce(
    (total, lesson) =>
      total +
      lesson.sentences.filter(
        (sentence) => sentence.text.trim() || sentence.speakText?.trim(),
      ).length,
    0,
  );

  const handleCreate = () => {
    const lesson = createLesson();
    navigate(`/lesson/${lesson.id}/edit`);
  };

  const handleSample = () => {
    const lesson = createSampleLesson();
    navigate(`/lesson/${lesson.id}/play`);
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    setImportTarget(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="app-shell">
      <AppHeader />
      <main className="app-main">
        <section className="list-hero">
          <div>
            <p className="eyebrow">For the classroom</p>
            <h1>
              문장을 담아 두고,
              <br />
              <em>버튼 한 번</em>으로 듣기.
            </h1>
            <p className="hero-copy">
              원어민 발음을 미리 준비해 두었다가 수업과 평가에서 바로 재생하세요.
              자료는 이 브라우저에 저장되고 JSON으로 백업할 수 있습니다.
            </p>
            <div className="hero-actions">
              <button
                type="button"
                className="btn btn-primary btn-large btn-pulse"
                onClick={handleCreate}
              >
                <Icon name="plus" size={20} />
                새 문장 세트
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => fileInputRef.current?.click()}
              >
                <Icon name="upload" size={18} />
                JSON 가져오기
              </button>
              {lessons.length > 0 ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => exportLessons()}
                >
                  <Icon name="download" size={18} />
                  전체 내보내기
                </button>
              ) : null}
            </div>
          </div>
          <div className="hero-stats" aria-label="자료 현황">
            <div>
              <strong>{lessons.length}</strong>
              <span>문장 세트</span>
            </div>
            <div>
              <strong>{totalSentences}</strong>
              <span>준비된 문장</span>
            </div>
            <div className="hero-stats-note">
              <Icon name="clock" size={16} />
              {saveStatus === 'saving'
                ? '저장하는 중…'
                : saveStatus === 'error'
                  ? '저장 실패'
                  : '자동 저장됨'}
            </div>
          </div>
        </section>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="visually-hidden"
          onChange={(event) => handleFileChange(event.target.files?.[0])}
        />

        <section className="lesson-section" aria-labelledby="lesson-list-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Library</p>
              <h2 id="lesson-list-title">내 문장 세트</h2>
            </div>
            {lessons.length > 0 ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleCreate}
              >
                <Icon name="plus" size={18} />
                새 세트
              </button>
            ) : null}
          </div>

          {lessons.length > 0 ? (
            <div className="list-tools">
              <label className="search-field">
                <Icon name="search" size={18} />
                <input
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="제목이나 문장으로 검색"
                  aria-label="문장 세트 검색"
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
              <div className="list-tools-meta">
                <span className="list-count" aria-live="polite">
                  {query.trim()
                    ? `검색 결과 ${sortedLessons.length}개`
                    : `전체 ${lessons.length}개`}
                </span>
                <label className="sort-field">
                  <span>정렬</span>
                  <select
                    value={sort}
                    onChange={(event) =>
                      updatePreferences({
                        lessonSort: event.target.value as LessonSort,
                      })
                    }
                    aria-label="문장 세트 정렬"
                  >
                    <option value="recent">최근 수정순</option>
                    <option value="title">제목순</option>
                    <option value="created">만든 날짜순</option>
                  </select>
                </label>
              </div>
            </div>
          ) : null}

          {lessons.length === 0 ? (
            <div className="empty-state">
              <div className="empty-art" aria-hidden="true">
                <span className="empty-circle empty-circle-one" />
                <span className="empty-circle empty-circle-two" />
                <span className="empty-play">
                  <Icon name="play" size={28} />
                </span>
              </div>
              <h2>아직 문장 세트가 없습니다</h2>
              <p>
                수업에 쓸 영어 문장을 먼저 담아 보세요. 예시 세트로 재생 화면을 바로
                확인할 수도 있습니다.
              </p>
              <div className="empty-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-large btn-pulse"
                  onClick={handleCreate}
                >
                  <Icon name="plus" size={20} />
                  첫 문장 세트 만들기
                </button>
                <button type="button" className="btn btn-ghost" onClick={handleSample}>
                  <Icon name="sparkles" size={18} />
                  예시로 시작하기
                </button>
              </div>
            </div>
          ) : sortedLessons.length === 0 ? (
            <div className="empty-state compact search-empty">
              <h2>검색 결과가 없습니다</h2>
              <p>
                다른 낱말로 찾아보거나 검색어를 지워 주세요. 제목, 설명, 영어 문장,
                우리말 뜻에서 찾습니다.
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setQuery('')}
              >
                <Icon name="x" size={17} />
                검색 지우기
              </button>
            </div>
          ) : (
            <div className="lesson-grid">
              {sortedLessons.map((lesson) => (
                <LessonCard
                  key={lesson.id}
                  lesson={lesson}
                  onPlay={() => navigate(`/lesson/${lesson.id}/play`)}
                  onEdit={() => navigate(`/lesson/${lesson.id}/edit`)}
                  onDuplicate={() => {
                    const copy = duplicateLesson(lesson.id);
                    if (copy) navigate(`/lesson/${copy.id}/edit`);
                  }}
                  onExport={() => exportLessons(lesson.id)}
                  onDelete={() => setDeleteTarget(lesson)}
                />
              ))}
            </div>
          )}
        </section>

        <section className="list-note">
          <div>
            <Icon name="info" size={18} />
            <p>
              자료는 이 브라우저에만 저장됩니다. 다른 기기로 옮기거나 백업하려면{' '}
              <button
                type="button"
                className="link-button"
                onClick={() => exportLessons()}
              >
                JSON으로 내보내기
              </button>
              를 사용하세요.
            </p>
          </div>
          <button
            type="button"
            className="link-button"
            onClick={() => setSettingsOpen(true)}
          >
            <Icon name="key" size={15} />
            Gemini API 키 설정
          </button>
        </section>
      </main>

      <footer className="app-footer">
        <span>영어 듣기 플레이어 v{APP_VERSION}</span>
        <span>브라우저 음성은 무료 · Gemini 음성은 선택</span>
      </footer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="문장 세트를 삭제할까요?"
        message={
          <>
            <strong>{deleteTarget ? lessonDisplayTitle(deleteTarget) : ''}</strong> 세트와 안의 문장이 모두 사라집니다.
            삭제 후 화면 아래 <strong>실행 취소</strong>로 되돌릴 수 있습니다.
          </>
        }
        confirmLabel="삭제"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteLesson(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />

      {importTarget ? (
        <ImportDialog file={importTarget} onClose={() => setImportTarget(null)} />
      ) : null}
    </div>
  );
}
