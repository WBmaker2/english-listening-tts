import type { Lesson } from '../types';
import { buildSpeakerAssignments } from '../player/queue';
import { formatDate } from './utils';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function buildAnswerSheetHtml(lesson: Lesson): string {
  const title = lesson.title.trim() || '제목 없는 세트';
  const date = new Date().toLocaleDateString('ko-KR');
  const sentences = lesson.sentences.filter(
    (sentence) => sentence.text.trim() || sentence.speakText?.trim(),
  );
  const speakerMap = buildSpeakerAssignments(sentences, lesson.settings);
  const questionRows = sentences
    .map(
      (_, index) => `
        <tr>
          <td class="num">${index + 1}</td>
          <td class="answer-line"></td>
          <td class="points"></td>
        </tr>`,
    )
    .join('');
  const answerRows = sentences
    .map(
      (sentence, index) => `
        <tr>
          <td class="num">${index + 1}</td>
          <td class="sentence">${escapeHtml(
            `${
              lesson.settings.dialogueMode && speakerMap.get(sentence.id)
                ? speakerMap.get(sentence.id) === 'male'
                  ? '남: '
                  : '여: '
                : ''
            }${sentence.text || sentence.speakText || ''}`,
          )}</td>
          <td class="translation">${escapeHtml(sentence.translation ?? '')}</td>
        </tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)} — 답안지</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; color: #14213d; font-family: "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", "Segoe UI", sans-serif; }
  .page { width: 210mm; min-height: 297mm; padding: 18mm 16mm; margin: 0 auto; background: #fff; }
  .page + .page { page-break-before: always; }
  header { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; padding-bottom: 10px; border-bottom: 2px solid #14213d; }
  h1 { margin: 0; font-size: 20pt; letter-spacing: -0.04em; }
  .meta { color: #59627a; font-size: 9pt; text-align: right; }
  .info { display: flex; gap: 22px; margin: 14px 0 18px; font-size: 10.5pt; }
  .info span { border-bottom: 1px solid #999; min-width: 90px; display: inline-block; height: 18px; }
  .instructions { margin: 0 0 12px; padding: 9px 12px; background: #f7f4ec; border-left: 3px solid #f2a93b; font-size: 9.5pt; line-height: 1.55; }
  table { width: 100%; border-collapse: collapse; font-size: 10pt; }
  th { padding: 6px 4px; border-top: 1px solid #14213d; border-bottom: 1px solid #14213d; font-size: 8.5pt; text-align: left; }
  th.num, td.num { width: 12mm; text-align: center; }
  th.points, td.points { width: 16mm; }
  td { padding: 4px; border-bottom: 1px solid #d9d3c7; }
  td.num { font-weight: 700; }
  td.answer-line { border-bottom: 1px solid #777; height: 26px; }
  td.points { border-bottom: 1px solid #777; }
  footer { margin-top: 18px; color: #8b8f9c; font-size: 8pt; text-align: center; }
  .answer-table td.sentence { font-family: "Avenir Next", "Segoe UI", Arial, sans-serif; }
  .answer-table td.translation { color: #59627a; font-size: 9pt; }
  @page { size: A4; margin: 0; }
  @media print { body { background: #fff; } .page { margin: 0; } }
</style>
</head>
<body>
  <section class="page">
    <header>
      <div>
        <h1>${escapeHtml(title)}</h1>
        <div class="meta">듣기 평가 답안지</div>
      </div>
      <div class="meta">${escapeHtml(date)} · ${sentences.length}문항</div>
    </header>
    <div class="info">
      <div>이름 <span></span></div>
      <div>반 <span></span></div>
      <div>번호 <span></span></div>
      <div>점수 <span></span></div>
    </div>
    <p class="instructions">문장을 듣고 답을 적으세요. 각 문항은 필요에 따라 다시 들을 수 있습니다.</p>
    <table>
      <thead>
        <tr><th class="num">번호</th><th>답안</th><th class="points">배점</th></tr>
      </thead>
      <tbody>${questionRows}</tbody>
    </table>
    <footer>영어 듣기 플레이어 · ${escapeHtml(formatDate(new Date().toISOString().slice(0, 10)))}</footer>
  </section>

  <section class="page">
    <header>
      <div>
        <h1>${escapeHtml(title)} — 교사용 정답</h1>
        <div class="meta">Answer key</div>
      </div>
      <div class="meta">${sentences.length}문항</div>
    </header>
    <p class="instructions">학생에게 배포하지 마세요. 문장과 우리말 뜻을 확인하는 교사용 자료입니다.</p>
    <table class="answer-table">
      <thead>
        <tr><th class="num">번호</th><th>문장</th><th>우리말 뜻</th></tr>
      </thead>
      <tbody>${answerRows}</tbody>
    </table>
    <footer>영어 듣기 플레이어 · 교사용</footer>
  </section>
</body>
</html>`;
}

export function printAnswerSheet(lesson: Lesson): boolean {
  const win = window.open('', '_blank', 'width=900,height=1100');
  if (!win) return false;
  win.document.open();
  win.document.write(buildAnswerSheetHtml(lesson));
  win.document.close();
  win.focus();
  window.setTimeout(() => win.print(), 350);
  return true;
}
