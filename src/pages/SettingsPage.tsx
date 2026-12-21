import React, { useRef } from 'react';
import { Check, Download, Globe, Upload, Volume2, VolumeX } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { tr, type UiLang } from '../utils/i18n';

export function SettingsPage() {
  const {
    uiLang,
    setUiLang,
    soundEnabled,
    toggleSound,
    exportBackup,
    importBackup,
    showToast,
  } = useLearner();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExport = async () => {
    const json = await exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mandarin-learning-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(tr(uiLang, 'Đã tải file sao lưu JSON', 'Backup JSON downloaded'));
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await importBackup(String(reader.result));
      } catch {
        showToast(tr(uiLang, 'File JSON không hợp lệ', 'Invalid JSON backup file'));
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const langOptions: Array<{
    code: UiLang;
    badge: string;
    name: string;
  }> = [
    { code: 'vi', badge: 'VN', name: 'Tiếng Việt' },
    { code: 'en', badge: 'EN', name: 'English' },
  ];

  return (
    <div className="page-content stack-lg">
      <h1>{tr(uiLang, 'Cài đặt', 'Settings')}</h1>

      {/* Language */}
      <section className="card stack-md" style={{ padding: '22px 24px' }}>
        <div className="row" style={{ gap: 8 }}>
          <Globe size={18} style={{ color: 'var(--ice-deep)' }} />
          <h2 style={{ margin: 0, fontSize: 17 }}>
            {tr(uiLang, 'Ngôn ngữ', 'Language')}
          </h2>
        </div>

        <div className="two-col" style={{ gap: 14 }}>
          {langOptions.map((opt) => {
            const active = uiLang === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => setUiLang(opt.code)}
                style={{
                  padding: '16px 20px',
                  borderRadius: 16,
                  border: active ? '2px solid #59B3F0' : '1.5px solid var(--border)',
                  background: active ? 'rgba(194, 233, 255, 0.36)' : 'rgba(255, 255, 255, 0.85)',
                  boxShadow: active
                    ? '0 8px 20px rgba(72, 162, 224, 0.14)'
                    : '0 2px 8px rgba(21, 34, 50, 0.04)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  cursor: 'pointer',
                  width: '100%',
                }}
              >
                <div className="row" style={{ gap: 10 }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: 32,
                      height: 24,
                      padding: '0 7px',
                      borderRadius: 8,
                      fontSize: 11.5,
                      fontWeight: 800,
                      letterSpacing: '0.04em',
                      background: active ? 'rgba(72, 162, 224, 0.18)' : 'var(--ice-mist)',
                      color: active ? 'var(--ice-deep)' : 'var(--muted)',
                    }}
                  >
                    {opt.badge}
                  </span>
                  <strong style={{ fontSize: 15.5, color: 'var(--ink)' }}>{opt.name}</strong>
                </div>
                {active && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 22,
                      height: 22,
                      borderRadius: 999,
                      background: '#48A2E0',
                      color: '#fff',
                      flexShrink: 0,
                    }}
                  >
                    <Check size={13} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Sound effects */}
      <section className="card row-between" style={{ padding: '20px 24px' }}>
        <div className="row" style={{ gap: 10 }}>
          {soundEnabled ? (
            <Volume2 size={18} style={{ color: 'var(--ice-deep)' }} />
          ) : (
            <VolumeX size={18} style={{ color: 'var(--muted)' }} />
          )}
          <h2 style={{ margin: 0, fontSize: 17 }}>
            {tr(uiLang, 'Hiệu ứng âm thanh', 'Sound effects')}
          </h2>
        </div>

        <button
          type="button"
          className={soundEnabled ? 'primary sm' : 'sm'}
          style={{ minWidth: 88, justifyContent: 'center' }}
          onClick={toggleSound}
        >
          {soundEnabled ? tr(uiLang, 'Đang bật', 'On') : tr(uiLang, 'Đang tắt', 'Off')}
        </button>
      </section>

      {/* Local Study Data */}
      <section className="card stack-md" style={{ padding: '22px 24px' }}>
        <div className="stack-xs">
          <h2 style={{ margin: 0, fontSize: 17 }}>
            {tr(uiLang, 'Dữ liệu học tập cục bộ', 'Local Study Data')}
          </h2>
          <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.55, margin: 0 }}>
            {tr(
              uiLang,
              'Toàn bộ tiến độ, lịch ôn tập, ghi chú và kết quả thi được lưu trực tiếp trên trình duyệt của bạn.',
              'All progress, spaced repetition history, notes, and mock test scores are saved locally in your browser.'
            )}
          </p>
        </div>

        <div className="row-wrap" style={{ gap: 10 }}>
          <button type="button" className="sm" onClick={handleExport}>
            <Download size={14} /> {tr(uiLang, 'Xuất bản sao lưu JSON', 'Export JSON Backup')}
          </button>
          <button type="button" className="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload size={14} /> {tr(uiLang, 'Khôi phục từ JSON', 'Import JSON Backup')}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={handleImport}
          />
        </div>
      </section>
    </div>
  );
}
