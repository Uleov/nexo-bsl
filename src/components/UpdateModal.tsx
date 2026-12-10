import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Sparkles, X } from 'lucide-react';
import { AppUpdateInfo } from '../types';

interface UpdateModalProps {
  info: AppUpdateInfo | null;
  onClose: () => void;
}

function formatMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 МБ';
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({ info, onClose }) => {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<{
    percent: number;
    receivedBytes: number;
    totalBytes: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = window.ideApi.onUpdateProgress((p) => {
      setProgress(p);
    });
    return unsub;
  }, []);

  if (!info) return null;

  const handleInstall = async () => {
    if (!info.downloadUrl || !info.assetName) {
      await window.ideApi.openExternalUrl(info.releaseUrl);
      onClose();
      return;
    }
    setDownloading(true);
    setErrorMsg(null);
    setProgress({ percent: 0, receivedBytes: 0, totalBytes: info.assetSize });
    const res = await window.ideApi.downloadAndInstallUpdate(info.downloadUrl, info.assetName);
    if (!res.ok) {
      setDownloading(false);
      setErrorMsg(res.message);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !downloading && onClose()}>
      <div className="modal-card update-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="update-title-row">
            <Sparkles size={16} color="#3574f0" />
            <span>Доступна новая версия Nexo BSL</span>
          </div>
          {!downloading && (
            <button className="icon-btn" onClick={onClose} title="Закрыть">
              <X size={15} />
            </button>
          )}
        </div>

        <div className="update-body">
          <div className="update-version-banner">
            <span className="update-ver-old">v{info.currentVersion}</span>
            <span className="update-ver-arrow">→</span>
            <span className="update-ver-new">v{info.latestVersion}</span>
            {info.assetSize > 0 && (
              <span className="update-size-label">({formatMb(info.assetSize)})</span>
            )}
          </div>

          <div className="update-question">
            На GitHub вышло обновление <b>{info.releaseTitle || `v${info.latestVersion}`}</b>. Обновить приложение сейчас?
          </div>

          {info.releaseNotes && (
            <div className="update-notes-box">
              {info.releaseNotes
                .replace(/\r?\n---\s*\r?\n+###\s*[^\n]*(?:Файлы релиза|Downloads)[\s\S]*$/i, '')
                .replace(/\r?\n###\s*[^\n]*(?:Файлы релиза|Downloads)[\s\S]*$/i, '')
                .trimEnd()}
            </div>
          )}

          {downloading && (
            <div className="update-progress-wrap">
              <div className="update-progress-track">
                <div
                  className="update-progress-fill"
                  style={{ width: `${progress?.percent ?? 0}%` }}
                />
              </div>
              <div className="update-progress-text">
                {progress && progress.percent >= 100
                  ? 'Запуск установщика...'
                  : `Скачивание обновления... ${progress?.percent ?? 0}%` +
                    (progress && progress.totalBytes > 0
                      ? ` (${formatMb(progress.receivedBytes)} / ${formatMb(progress.totalBytes)})`
                      : '')}
              </div>
            </div>
          )}

          {errorMsg && <div className="update-error-box">{errorMsg}</div>}
        </div>

        <div className="update-footer">
          <button
            className="ext-btn"
            disabled={downloading}
            onClick={() => window.ideApi.openExternalUrl(info.releaseUrl)}
          >
            <ExternalLink size={13} /> Открыть на GitHub
          </button>
          <div className="update-footer-right">
            <button className="ext-btn" disabled={downloading} onClick={onClose}>
              Позже
            </button>
            <button
              className="ext-btn ext-btn-primary"
              disabled={downloading}
              onClick={handleInstall}
            >
              <Download size={13} /> {downloading ? 'Обновление...' : 'Обновить'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
