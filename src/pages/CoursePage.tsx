import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, FileCheck2, ImagePlus, Lock, Search } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { pickText, tr } from '../utils/i18n';

interface CoursePageProps {
  courseId: 'hsk1' | 'hsk2' | 'hsk3';
  onOpenLesson: (lessonId: string) => void;
  onOpenMockTest: (testId: string) => void;
}

const SOFT_COVERS = [
  'linear-gradient(145deg, #E2EEF9, #EFF4FA)',
  'linear-gradient(145deg, #E4EFF6, #EEF6F5)',
  'linear-gradient(145deg, #E8ECF8, #F1F4FA)',
  'linear-gradient(145deg, #E3F0F6, #F4EFF6)',
  'linear-gradient(145deg, #E5F2F0, #ECF3FA)',
];

export function CoursePage({ courseId, onOpenLesson, onOpenMockTest }: CoursePageProps) {
  const { manifest, snapshot, setLessonCover, showToast, uiLang } = useLearner();
  const [query, setQuery] = useState('');
  const [failedStatic, setFailedStatic] = useState<Record<string, boolean>>({});
  const fileRef = useRef<HTMLInputElement | null>(null);
  const targetLessonRef = useRef<string | null>(null);

  const course = manifest?.courses.find((c) => c.course_id === courseId);

  const filteredLessons = useMemo(() => {
    if (!course) return [];
    const q = query.trim().toLowerCase();
    if (!q) return course.lessons;
    return course.lessons.filter(
      (l) =>
        l.title.zh.includes(q) ||
        l.title.vi.toLowerCase().includes(q) ||
        (l.title.en ?? '').toLowerCase().includes(q) ||
        String(l.lesson_no).includes(q)
    );
  }, [course, query]);

  if (!course) return null;

  if (!course.available || course.lessons.length === 0) {
    return (
      <div className="page-content stack-lg">
        <h1>HSK {course.level}</h1>
        <div className="card stack-sm" style={{ textAlign: 'center', padding: 48 }}>
          <div style={{ margin: '0 auto', color: 'var(--muted)' }}>
            <Lock size={34} />
          </div>
          <h3>{tr(uiLang, 'Sắp ra mắt', 'Coming Soon')}</h3>
          <p className="muted" style={{ maxWidth: 460, margin: '0 auto', fontSize: 14 }}>
            {tr(
              uiLang,
              `Thả gói dữ liệu JSON HSK ${course.level} vào thư mục public/data/lessons/ để mở khóa tự động.`,
              `Drop HSK ${course.level} JSON lesson files into public/data/lessons/ to unlock automatically.`
            )}
          </p>
        </div>
      </div>
    );
  }

  const handleUploadClick = (e: React.MouseEvent, lessonId: string) => {
    e.stopPropagation();
    targetLessonRef.current = lessonId;
    fileRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const lid = targetLessonRef.current;
    e.target.value = '';
    if (!file || !lid) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        await setLessonCover(lid, reader.result);
        showToast(tr(uiLang, 'Đã cập nhật ảnh bìa', 'Cover image updated'));
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="page-content wide stack-lg">
      <div className="row-between">
        <h1>HSK {course.level}</h1>
        <div style={{ position: 'relative', width: 'min(280px, 100%)' }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--muted)',
            }}
          />
          <input
            type="text"
            style={{ width: '100%', paddingLeft: 36 }}
            placeholder={tr(uiLang, 'Tìm bài học...', 'Search lessons...')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleFileChange} />

      {/* 3-Column Lesson Grid with 60% Cover Image Area */}
      <div className="lessons-grid">
        {filteredLessons.map((lesson) => {
          const donePages = Object.values(snapshot.pageProgress).filter(
            (p) => p.lessonId === lesson.lesson_id && p.completed
          ).length;
          const pct = Math.min(
            100,
            Math.round((donePages / Math.max(1, lesson.page_count)) * 100)
          );

          const customCover = snapshot.lessonCovers[lesson.lesson_id];
          const staticUrl = `${import.meta.env.BASE_URL}covers/${lesson.lesson_id}.jpg`;
          const showStatic = !customCover && !failedStatic[lesson.lesson_id];

          return (
            <article
              key={lesson.lesson_id}
              className="lesson-cover-card"
              onClick={() => onOpenLesson(lesson.lesson_id)}
            >
              <div
                className="lesson-cover-media"
                style={{ background: SOFT_COVERS[(lesson.lesson_no - 1) % SOFT_COVERS.length] }}
              >
                {customCover ? (
                  <img src={customCover} alt={lesson.title.zh} />
                ) : showStatic ? (
                  <img
                    src={staticUrl}
                    alt={lesson.title.zh}
                    onError={() =>
                      setFailedStatic((prev) => ({ ...prev, [lesson.lesson_id]: true }))
                    }
                  />
                ) : (
                  <div style={{ textAlign: 'center', color: 'rgba(47, 95, 143, 0.36)', userSelect: 'none' }}>
                    <div className="zh" style={{ fontSize: 42, fontWeight: 700, lineHeight: 1.1 }}>
                      第{lesson.lesson_no}课
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  className="lesson-cover-upload"
                  onClick={(e) => handleUploadClick(e, lesson.lesson_id)}
                  title={tr(uiLang, 'Thêm ảnh bìa', 'Change cover image')}
                >
                  <ImagePlus size={14} /> {tr(uiLang, 'Ảnh bìa', 'Cover')}
                </button>
              </div>

              <div className="lesson-cover-body">
                <div>
                  <span className="eyebrow">
                    {tr(uiLang, 'BÀI', 'LESSON')} {String(lesson.lesson_no).padStart(2, '0')}
                  </span>
                  <h3
                    className="zh"
                    style={{
                      fontSize: 16.5,
                      marginTop: 3,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {lesson.title.zh}
                  </h3>
                  <div
                    className="muted"
                    style={{
                      fontSize: 12.5,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {pickText(uiLang, lesson.title.vi, lesson.title.en)}
                  </div>
                </div>

                <div>
                  <div className="row-between" style={{ fontSize: 11.5, marginBottom: 4 }}>
                    <span className="muted">{tr(uiLang, 'Tiến độ', 'Progress')}</span>
                    <span className="muted" style={{ fontWeight: 700 }}>
                      {pct}%
                    </span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Mock Test Card */}
      {course.mock_tests.length > 0 && (
        <div className="stack-sm">
          {course.mock_tests.map((mt) => (
            <div
              key={mt.test_id}
              className="card row-between"
              style={{ cursor: 'pointer' }}
              onClick={() => onOpenMockTest(mt.test_id)}
            >
              <div className="stack-xs">
                <span className="pill" style={{ width: 'fit-content' }}>
                  <FileCheck2 size={13} /> {tr(uiLang, `Đề thi thử HSK ${mt.hsk_level}`, `HSK ${mt.hsk_level} Mock Test`)}
                </span>
                <h2 className="zh">{mt.title.zh}</h2>
                <div className="muted" style={{ fontSize: 14 }}>{pickText(uiLang, mt.title.vi, mt.title.en)}</div>
              </div>
              <button type="button" className="primary">
                {tr(uiLang, 'Làm đề', 'Start Test')} <ArrowRight size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
