import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, RefreshCw, Send, Sparkles } from 'lucide-react';
import { AppReleaseEntry } from '../types';

interface ReleasesTabProps {
  currentVersion: string;
  onHasUpdateDetected?: (hasUpdate: boolean) => void;
}

function formatDateRu(iso: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function formatMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

function stripDownloadsSection(body: string): string {
  const cut = body.search(/\r?\n---\s*\r?\n+###\s*[^\n]*(?:Файлы релиза|Downloads)/i);
  if (cut !== -1) return body.slice(0, cut).trimEnd();
  const cut2 = body.search(/\r?\n###\s*[^\n]*(?:Файлы релиза|Downloads)/i);
  if (cut2 !== -1) return body.slice(0, cut2).trimEnd();
  return body.trimEnd();
}

function renderReleaseLines(body: string) {
  const lines = stripDownloadsSection(body).split(/\r?\n/);
  return lines.map((line, idx) => {
    const t = line.trim();
    if (!t) return <div key={idx} className="rel-spacer" />;
    if (t === '---') return <div key={idx} className="rel-hr" />;
    if (t.startsWith('### ')) {
      return (
        <div key={idx} className="rel-h3">
          {t.slice(4)}
        </div>
      );
    }
    if (t.startsWith('## ')) {
      return (
        <div key={idx} className="rel-h2">
          {t.slice(3)}
        </div>
      );
    }
    if (t.startsWith('- ') || t.startsWith('* ')) {
      const indent = line.search(/\S/) >= 2;
      const content = t.slice(2);
      return (
        <div key={idx} className={`rel-li ${indent ? 'rel-li-sub' : ''}`}>
          <span className="rel-bullet">•</span>
          <span>{renderInlineFormatting(content)}</span>
        </div>
      );
    }
    return (
      <div key={idx} className="rel-p">
        {renderInlineFormatting(t)}
      </div>
    );
  });
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)]+\))/g);
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**')) {
      return <strong key={i}>{p.slice(2, -2)}</strong>;
    }
    if (p.startsWith('`') && p.endsWith('`')) {
      return (
        <code key={i} className="rel-code">
          {p.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = p.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (linkMatch) {
      const [, label, url] = linkMatch;
      return (
        <a
          key={i}
          href={url}
          className="rel-link"
          title={url}
          onClick={(e) => {
            e.preventDefault();
            void window.ideApi.openExternalUrl(url);
          }}
        >
          {label}
        </a>
      );
    }
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}

export const ReleasesTab: React.FC<ReleasesTabProps> = ({
  currentVersion,
  onHasUpdateDetected,
}) => {
  const [releases, setReleases] = useState<AppReleaseEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingTag, setDownloadingTag] = useState<string | null>(null);
  const [progress, setProgress] = useState<{
    percent: number;
    receivedBytes: number;
    totalBytes: number;
  } | null>(null);

  const loadReleases = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await window.ideApi.listAppReleases();
      if (res.error) {
        setError(res.error);
      } else {
        setReleases(res.releases);
        onHasUpdateDetected?.(res.releases.some((r) => r.isNewer));
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [onHasUpdateDetected]);

  useEffect(() => {
    void loadReleases();
    const unsub = window.ideApi.onUpdateProgress((p) => setProgress(p));
    return unsub;
  }, [loadReleases]);

  const handleInstall = async (rel: AppReleaseEntry) => {
    if (!rel.downloadUrl || !rel.assetName) {
      await window.ideApi.openExternalUrl(rel.htmlUrl);
      return;
    }
    setDownloadingTag(rel.tag);
    setProgress({ percent: 0, receivedBytes: 0, totalBytes: rel.assetSize });
    setError(null);
    const res = await window.ideApi.downloadAndInstallUpdate(rel.downloadUrl, rel.assetName);
    if (!res.ok) {
      setDownloadingTag(null);
      setError(res.message);
    }
  };

  const newest = releases.find((r) => r.isNewer);

  return (
    <div className="releases-root">
      <div className="releases-topbar">
        <div className="releases-status-block">
          {newest ? (
            <>
              <Sparkles size={16} color="#3574f0" />
              <span>
                Доступна новая версия <b>v{newest.version}</b> (у вас установлена <b>v{currentVersion}</b>)
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 size={16} color="#16a34a" />
              <span>
                Установлена актуальная версия <b>Nexo BSL v{currentVersion}</b>
              </span>
            </>
          )}
        </div>
        <div className="releases-top-actions">
          {newest && (
            <button
              className="ext-btn ext-btn-primary"
              disabled={Boolean(downloadingTag)}
              onClick={() => handleInstall(newest)}
            >
              <Download size={13} /> Обновить до v{newest.version}
            </button>
          )}
          <button
            className="ext-btn"
            disabled={loading || Boolean(downloadingTag)}
            onClick={() => loadReleases()}
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} /> Проверить
          </button>
          <button
            className="ext-btn"
            onClick={() => window.ideApi.openExternalUrl('https://t.me/nexobsl')}
            title="Перейти в Telegram-группу Nexo BSL"
          >
            <Send size={13} color="#26a5e4" /> Telegram-группа
          </button>
          <button
            className="ext-btn"
            onClick={() => window.ideApi.openExternalUrl('https://github.com/Uleov/nexo-bsl/releases')}
          >
            <ExternalLink size={13} /> GitHub Releases
          </button>
        </div>
      </div>

      {downloadingTag && (
        <div className="releases-progress-banner">
          <div className="update-progress-track">
            <div
              className="update-progress-fill"
              style={{ width: `${progress?.percent ?? 0}%` }}
            />
          </div>
          <div className="update-progress-text">
            {progress && progress.percent >= 100
              ? 'Запуск установщика...'
              : `Скачивание ${downloadingTag}... ${progress?.percent ?? 0}%` +
                (progress && progress.totalBytes > 0
                  ? ` (${formatMb(progress.receivedBytes)} / ${formatMb(progress.totalBytes)})`
                  : '')}
          </div>
        </div>
      )}

      {error && <div className="releases-error">{error}</div>}

      <div className="releases-scroll">
        {loading && releases.length === 0 ? (
          <div className="releases-empty">Загрузка истории релизов с GitHub...</div>
        ) : releases.length === 0 ? (
          <div className="releases-empty">Релизы не найдены.</div>
        ) : (
          <div className="releases-list">
            {releases.map((rel, idx) => (
              <div
                key={rel.tag}
                className={`release-card ${rel.isNewer ? 'release-newer' : ''} ${
                  rel.isCurrent ? 'release-current' : ''
                }`}
              >
                <div className="release-card-header">
                  <div className="release-card-title-group">
                    <span className="release-tag">{rel.tag}</span>
                    <span className="release-name">{rel.title}</span>
                    {idx === 0 && <span className="rel-badge rel-badge-latest">Последняя</span>}
                    {rel.isCurrent && <span className="rel-badge rel-badge-current">Установлена</span>}
                    {rel.isNewer && <span className="rel-badge rel-badge-new">Доступно обновление</span>}
                  </div>
                  <div className="release-card-meta">
                    {rel.publishedAt && (
                      <span className="release-date">{formatDateRu(rel.publishedAt)}</span>
                    )}
                    {rel.downloadUrl && (
                      <button
                        className={`ext-btn ${rel.isNewer ? 'ext-btn-primary' : ''}`}
                        disabled={Boolean(downloadingTag)}
                        onClick={() => handleInstall(rel)}
                      >
                        <Download size={12} />
                        {rel.isNewer ? 'Обновить' : 'Скачать'}
                        {rel.assetSize > 0 ? ` (${formatMb(rel.assetSize)})` : ''}
                      </button>
                    )}
                    <button
                      className="ext-btn"
                      onClick={() => window.ideApi.openExternalUrl(rel.htmlUrl)}
                      title="Открыть страницу релиза на GitHub"
                    >
                      <ExternalLink size={12} />
                    </button>
                  </div>
                </div>
                {rel.body && <div className="release-card-body">{renderReleaseLines(rel.body)}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
