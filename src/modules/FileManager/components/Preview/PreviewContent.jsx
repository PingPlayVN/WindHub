import { useEffect, useRef, useState } from 'react';
import { ExternalLink, FileText, Lock, Maximize2, Music, Unlock } from 'lucide-react';
import { PDFViewer } from '@embedpdf/react-pdf-viewer';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { generateAndSaveVideoThumbnail } from '@/services/thumbnail';
import { AsciiSkeleton, AsciiReveal } from '@/components/ui/AsciiReveal';

function LoadingState({ label = 'Đang chuẩn bị nội dung xem trước...' }) {
  return (
    <div className="m-auto flex w-full max-w-md flex-col items-center gap-4 p-8 text-center">
      <div className="w-full rounded-2xl border border-white/10 bg-white/[0.03] p-6 shadow-sm">
        <AsciiSkeleton variant="scan" lines={4} widths={['90%', '100%', '75%', '50%']} className="font-mono text-xs opacity-75" />
      </div>
      <p className="font-mono text-xs text-slate-400">{label}</p>
    </div>
  );
}

function UnavailablePreview({ url, isLocked, message = 'Định dạng này chưa hỗ trợ xem trước trực tiếp.' }) {
  return <div className="m-auto flex max-w-md flex-col items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-slate-300"><div className="rounded-2xl bg-primary-500/10 p-4 text-primary-400"><FileText size={40} /></div><div><p className="font-medium text-white">Không thể xem trước</p><p className="mt-2 text-sm leading-6 text-slate-400">{message}</p></div>{url && !isLocked && <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary-500"><ExternalLink size={17} /> Mở hoặc tải tệp</a>}</div>;
}

function LocalTextViewer({ url }) {
  const [content, setContent] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal }).then((response) => {
      if (!response.ok) throw new Error();
      return response.text();
    }).then(setContent).catch((reason) => {
      if (reason.name !== 'AbortError') setError('Không thể đọc nội dung tệp này.');
    });
    return () => controller.abort();
  }, [url]);
  if (error) return <LoadingState label={error} />;
  if (content === null) return <LoadingState />;
  return (
    <AsciiReveal preset="decode" speed={1.5}>
      <pre className="min-h-full whitespace-pre-wrap break-words bg-white p-5 font-mono text-sm leading-6 text-slate-800">{content}</pre>
    </AsciiReveal>
  );
}

function LocalDocxViewer({ url }) {
  const [content, setContent] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal }).then((response) => {
      if (!response.ok) throw new Error();
      return response.arrayBuffer();
    }).then((arrayBuffer) => mammoth.extractRawText({ arrayBuffer })).then(({ value }) => {
      setContent(value || 'Tệp không có nội dung văn bản để hiển thị.');
    }).catch((reason) => {
      if (reason.name !== 'AbortError') setError('Không thể đọc tệp DOCX này.');
    });
    return () => controller.abort();
  }, [url]);
  if (error) return <LoadingState label={error} />;
  if (content === null) return <LoadingState />;
  return <article className="min-h-full bg-white px-6 py-8 text-[15px] leading-7 text-slate-800 sm:px-10"><div className="mx-auto max-w-3xl whitespace-pre-wrap break-words">{content}</div></article>;
}

function LocalSpreadsheetViewer({ url }) {
  const [sheet, setSheet] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal }).then((response) => {
      if (!response.ok) throw new Error();
      return response.arrayBuffer();
    }).then((arrayBuffer) => {
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!firstSheet) throw new Error();
      return XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' }).slice(0, 500);
    }).then(setSheet).catch((reason) => {
      if (reason.name !== 'AbortError') setError('Không thể đọc bảng tính này.');
    });
    return () => controller.abort();
  }, [url]);
  if (error) return <LoadingState label={error} />;
  if (sheet === null) return <LoadingState />;
  if (!sheet.length) return <LoadingState label="Bảng tính chưa có dữ liệu." />;
  return <div className="min-h-full overflow-auto bg-white p-3"><table className="min-w-full border-collapse text-left text-sm text-slate-800"><tbody>{sheet.map((row, rowIndex) => <tr key={rowIndex} className={rowIndex === 0 ? 'bg-slate-100 font-semibold' : 'hover:bg-slate-50'}>{row.map((cell, cellIndex) => <td key={cellIndex} className="max-w-80 border border-slate-200 px-3 py-2 align-top break-words">{String(cell)}</td>)}</tr>)}</tbody></table></div>;
}

function LocalPptxViewer({ url }) {
  const [slides, setSlides] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal }).then((response) => {
      if (!response.ok) throw new Error();
      return response.arrayBuffer();
    }).then((arrayBuffer) => JSZip.loadAsync(arrayBuffer)).then(async (archive) => {
      const slideFiles = Object.keys(archive.files).filter((path) => /^ppt\/slides\/slide\d+\.xml$/.test(path)).sort((first, second) => Number(first.match(/\d+/)?.[0]) - Number(second.match(/\d+/)?.[0]));
      const parsedSlides = await Promise.all(slideFiles.map(async (path, index) => {
        const xml = await archive.file(path).async('text');
        const document = new DOMParser().parseFromString(xml, 'application/xml');
        const text = Array.from(document.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/main', 't')).map((node) => node.textContent).filter(Boolean).join(' ');
        return { number: index + 1, text: text || 'Slide không có văn bản.' };
      }));
      if (!parsedSlides.length) throw new Error();
      return parsedSlides;
    }).then(setSlides).catch((reason) => {
      if (reason.name !== 'AbortError') setError('Không thể đọc tệp PPTX này.');
    });
    return () => controller.abort();
  }, [url]);
  if (error) return <LoadingState label={error} />;
  if (slides === null) return <LoadingState />;
  return <div className="min-h-full space-y-5 bg-slate-100 p-4 sm:p-8">{slides.map((slide) => <section key={slide.number} className="mx-auto flex aspect-video max-w-4xl flex-col justify-center overflow-auto rounded-xl bg-white p-7 shadow-sm sm:p-12"><span className="mb-5 text-xs font-semibold uppercase tracking-widest text-primary-600">Slide {slide.number}</span><p className="whitespace-pre-wrap break-words text-lg leading-relaxed text-slate-800 sm:text-2xl">{slide.text}</p></section>)}</div>;
}

function LocalDocumentViewer({ url, extension }) {
  if (extension === 'pdf') return <PDFViewer config={{ src: url, theme: { preference: 'dark' }, tabBar: 'never' }} className="h-full w-full" style={{ height: '100%', width: '100%' }} />;
  if (extension === 'docx') return <LocalDocxViewer key={url} url={url} />;
  if (['xlsx', 'xls', 'csv'].includes(extension)) return <LocalSpreadsheetViewer key={url} url={url} />;
  if (extension === 'pptx') return <LocalPptxViewer key={url} url={url} />;
  return <LocalTextViewer key={url} url={url} />;
}

function isCoarseMobileDevice() {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const smallSide = Math.min(window.screen?.width || 9999, window.screen?.height || 9999) <= 600;
  return coarse || smallSide;
}

// Minimum virtual CSS viewport fed to Google Drive's /preview iframe in landscape/fullscreen
// so Google's internal Material 3 player NEVER hits its broken < 960x480 mobile breakpoint
// (which pushes the seekbar to top:0 and stacks oversized control pills).
const GDRIVE_MIN_LANDSCAPE_W = 1040;
const GDRIVE_MIN_LANDSCAPE_H = 560;

function GoogleDriveFrame({
  url,
  isLocked,
  isVideo = false,
  title = 'Google Drive Preview',
  isImmersive = false,
  onToggleFullscreen,
}) {
  const hostRef = useRef(null);
  const iframeRef = useRef(null);
  const shieldHintTimerRef = useRef(null);
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [isMobileTouch] = useState(() => isCoarseMobileDevice());
  const [screenGuardEnabled, setScreenGuardEnabled] = useState(true);
  const [playedUrl, setPlayedUrl] = useState(null);
  const [showShieldHint, setShowShieldHint] = useState(false);

  const hasStartedPlayback = playedUrl === url;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const nextW = Math.round(rect.width);
      const nextH = Math.round(rect.height);
      setStageSize((prev) => (prev.w === nextW && prev.h === nextH ? prev : { w: nextW, h: nextH }));
    };

    measure();
    let ro;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    window.addEventListener('orientationchange', measure);
    window.visualViewport?.addEventListener('resize', measure);

    return () => {
      ro?.disconnect();
      window.removeEventListener('orientationchange', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, []);

  // Detect the initial tap on Google Drive's center Play (▶) triangle via cross-origin iframe focus transfer,
  // then automatically arm the upper-screen Touch Guard 900ms later so subsequent taps on the movie frame do NOT pause.
  useEffect(() => {
    if (!isVideo || hasStartedPlayback) return undefined;
    let armTimer = null;

    const handleWindowBlur = () => {
      if (document.activeElement && document.activeElement === iframeRef.current) {
        armTimer = window.setTimeout(() => {
          setPlayedUrl(url);
        }, 900);
      }
    };

    window.addEventListener('blur', handleWindowBlur);
    return () => {
      if (armTimer) clearTimeout(armTimer);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [hasStartedPlayback, isVideo, url]);

  useEffect(() => {
    return () => {
      if (shieldHintTimerRef.current) clearTimeout(shieldHintTimerRef.current);
    };
  }, []);

  // Apply virtual desktop scaling whenever in landscape (w > h) and height < 560px or width < 1040px
  const isLandscapeBox = stageSize.w > stageSize.h && stageSize.w > 0 && stageSize.h > 0;
  const needsDesktopScale =
    isLandscapeBox && (stageSize.h < GDRIVE_MIN_LANDSCAPE_H || stageSize.w < GDRIVE_MIN_LANDSCAPE_W);

  const activeScale = needsDesktopScale
    ? Math.min(1, stageSize.w / GDRIVE_MIN_LANDSCAPE_W, stageSize.h / GDRIVE_MIN_LANDSCAPE_H)
    : 1;

  let iframeStyle;
  if (needsDesktopScale) {
    iframeStyle = {
      width: `${Math.ceil(stageSize.w / activeScale)}px`,
      height: `${Math.ceil(stageSize.h / activeScale)}px`,
      transform: `scale(${activeScale})`,
      transformOrigin: '0 0',
    };
  }

  // Keep the bottom control bar strip (seekbar + Play/Pause ▶/|| button + 10s + settings) uncovered
  // while shielding the entire upper ~78-80% movie canvas from accidental pause taps.
  const openBottomControlStripPx = needsDesktopScale
    ? Math.max(78, Math.round(122 * activeScale))
    : isMobileTouch
      ? 96
      : 112;

  const isShieldArmed = Boolean(isVideo && screenGuardEnabled && hasStartedPlayback);

  const handleBlockedScreenTap = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setShowShieldHint(true);
    if (shieldHintTimerRef.current) clearTimeout(shieldHintTimerRef.current);
    shieldHintTimerRef.current = window.setTimeout(() => {
      setShowShieldHint(false);
    }, 1500);
  };

  return (
    <div ref={hostRef} className="relative h-full w-full overflow-hidden bg-black">
      <iframe
        ref={iframeRef}
        src={url}
        allowFullScreen={!isMobileTouch}
        allow={
          isMobileTouch
            ? 'autoplay; picture-in-picture; encrypted-media'
            : 'autoplay; fullscreen; picture-in-picture; encrypted-media'
        }
        title={title}
        style={iframeStyle}
        className={
          needsDesktopScale
            ? 'wh-gdrive-iframe absolute top-0 left-0 border-0 bg-black'
            : 'wh-gdrive-iframe absolute inset-0 h-full w-full border-0 bg-[#f9fafb] dark:bg-black'
        }
      />
      {isLocked && <div aria-hidden="true" className="absolute right-0 top-0 z-10 h-14 w-14 bg-transparent" />}

      {/* Anti-Accidental-Pause Screen Shield: blocks taps on the video frame from pausing, leaving bottom Play/Pause ▶/|| bar active */}
      {isShieldArmed && (
        <div
          aria-hidden="true"
          onClick={handleBlockedScreenTap}
          style={{ bottom: `${openBottomControlStripPx}px` }}
          className="wh-video-touch-guard absolute inset-x-0 top-0 z-15 bg-transparent select-none"
        />
      )}

      {showShieldHint && isShieldArmed && (
        <div className="pointer-events-none absolute top-14 left-1/2 z-25 -translate-x-1/2 rounded-full border border-white/15 bg-black/75 px-3.5 py-1.5 text-[11px] font-medium whitespace-nowrap text-white/90 shadow-lg backdrop-blur-md">
          Nhấn nút ▶ / || ở thanh dưới để Tạm dừng
        </div>
      )}

      {/* Top-Left Utility Pills (Fullscreen & Screen Touch-Guard Toggle) */}
      <div
        style={{
          left: isImmersive
            ? 'calc(max(0.65rem, env(safe-area-inset-left, 0px)) + 5.25rem)'
            : '0.625rem',
          top: isImmersive ? 'max(0.65rem, env(safe-area-inset-top, 0px))' : '0.625rem',
        }}
        className="absolute z-20 flex items-center gap-1.5"
      >
        {isMobileTouch && onToggleFullscreen && !isImmersive && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            title="Toàn màn hình xoay ngang"
            aria-label="Toàn màn hình xoay ngang"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/75 px-3 py-1.5 text-[11px] font-semibold text-white/95 shadow-lg backdrop-blur-md active:scale-95 cursor-pointer"
          >
            <Maximize2 size={13} />
            <span>Toàn màn hình ngang</span>
          </button>
        )}

        {isVideo && (
          <button
            type="button"
            onClick={() => {
              if (!hasStartedPlayback) {
                setPlayedUrl(url);
                setScreenGuardEnabled(true);
              } else {
                setScreenGuardEnabled((prev) => !prev);
              }
              setShowShieldHint(false);
            }}
            title={
              screenGuardEnabled
                ? 'Đang chặn chạm màn hình gây Pause (Bấm để mở chạm tự do khi chỉnh ⚙️ Cài đặt)'
                : 'Bật lại chặn chạm màn hình gây Pause'
            }
            aria-label="Khóa chạm màn hình video"
            className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold shadow-lg backdrop-blur-md active:scale-95 cursor-pointer transition-colors ${
              screenGuardEnabled
                ? 'border-[#ff6a00]/55 bg-black/70 text-white/95'
                : 'border-white/20 bg-black/60 text-zinc-300'
            }`}
          >
            {screenGuardEnabled ? <Lock size={12} className="text-[#ff6a00]" /> : <Unlock size={12} />}
            <span>{screenGuardEnabled ? 'Khóa chạm' : 'Mở chạm'}</span>
          </button>
        )}
      </div>
    </div>
  );
}

export default function PreviewContent({
  previewFile,
  viewerEngine,
  setViewerEngine,
  isImmersive = false,
  onToggleFullscreen,
}) {
  const [mediaError, setMediaError] = useState(false);
  const { type, url, name, isLocked } = previewFile;
  const isGDrive = url.includes('drive.google.com') || url.includes('docs.google.com');

  if (type !== 'document' && type !== 'image' && type !== 'video' && type !== 'audio') return <UnavailablePreview url={url} isLocked={isLocked} />;
  if (isGDrive && (type === 'image' || type === 'video')) {
    return (
      <div className={isImmersive ? 'flex h-full w-full flex-col p-0' : 'flex h-full w-full flex-col p-2 sm:p-4'}>
        <div
          className={`wh-gdrive-stage relative min-h-0 w-full flex-1 overflow-hidden bg-black ${
            isImmersive ? 'rounded-none border-0' : 'rounded-xl border border-white/10 shadow-inner'
          }`}
        >
          <GoogleDriveFrame
            url={url}
            isLocked={isLocked}
            isVideo={type === 'video'}
            isImmersive={isImmersive}
            onToggleFullscreen={type === 'video' ? onToggleFullscreen : undefined}
          />
        </div>
      </div>
    );
  }
  if (type === 'image') return mediaError ? <UnavailablePreview url={url} isLocked={isLocked} message="Không thể tải hình ảnh." /> : <img key={url} src={url} alt={name} onError={() => setMediaError(true)} className="max-h-[75vh] max-w-full rounded-xl object-contain shadow-[0_0_30px_rgba(0,0,0,0.5)]" />;
  if (type === 'video') return mediaError ? <UnavailablePreview url={url} isLocked={isLocked} message="Không thể tải video." /> : <video src={url} controls autoPlay playsInline crossOrigin="anonymous" onClick={(event) => { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientY < rect.bottom - 58) event.preventDefault(); }} onError={() => setMediaError(true)} onLoadedData={(event) => { if (!previewFile.thumbnailUrl) { const video = event.target; setTimeout(() => { try { const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = (video.videoHeight / video.videoWidth) * 320; canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height); canvas.toBlob((blob) => { if (blob) generateAndSaveVideoThumbnail(previewFile.id, blob); }, 'image/jpeg', 0.7); } catch { console.log('Lỗi tạo thumbnail nội bộ'); } }, 1000); } }} className={isImmersive ? 'h-full max-h-none w-full bg-black object-contain outline-none' : 'max-h-[75vh] w-full rounded-xl bg-black outline-none'} />;
  if (type === 'audio') return <div className="flex w-full max-w-md flex-col items-center justify-center rounded-2xl border border-white/5 bg-[#111] p-12 shadow-2xl"><div className="mb-8 flex h-24 w-24 items-center justify-center rounded-full bg-primary-500/20 text-primary-500"><Music size={48} /></div><audio src={url} controls autoPlay className="w-full" /></div>;

  const extension = url.split('?')[0].split('.').pop()?.toLowerCase() || '';
  const locallySupported = ['pdf', 'txt', 'docx', 'xlsx', 'xls', 'csv', 'pptx'].includes(extension);
  const activeEngine = (isGDrive && viewerEngine === 'microsoft') ? 'gdrive' : viewerEngine;
  const localName = extension === 'docx' ? 'Trình xem DOCX' : ['xlsx', 'xls', 'csv'].includes(extension) ? 'Bảng tính Excel' : extension === 'pptx' ? 'Slide Trình chiếu' : extension === 'pdf' ? 'PDF Viewer' : 'Trình xem Nội bộ';
  const frameUrl = activeEngine === 'google' ? `https://docs.google.com/viewer?url=${encodeURIComponent(url)}&embedded=true` : `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;

  return (
    <div className={isImmersive ? 'flex h-full w-full flex-col p-0' : 'flex h-full w-full flex-col p-4 sm:p-5'}>
      {!isImmersive && (
        <div className="mb-3 flex shrink-0 flex-wrap justify-end gap-2">
          {isGDrive ? (
            <button type="button" className="rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg shadow-primary-600/30">Google Drive Preview</button>
          ) : (
            <>
              {locallySupported && <button type="button" onClick={() => setViewerEngine('local')} className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${activeEngine === 'local' ? 'bg-primary-600 text-white shadow-lg shadow-primary-600/30' : 'bg-slate-800 text-slate-400 hover:text-white'}`}>{localName}</button>}
              <button type="button" onClick={() => setViewerEngine('microsoft')} className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${activeEngine === 'microsoft' ? 'bg-primary-600 text-white shadow-lg shadow-primary-600/30' : 'bg-slate-800 text-slate-400 hover:text-white'}`}>Microsoft Viewer</button>
              <button type="button" onClick={() => setViewerEngine('google')} className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${activeEngine === 'google' ? 'bg-primary-600 text-white shadow-lg shadow-primary-600/30' : 'bg-slate-800 text-slate-400 hover:text-white'}`}>Google Viewer</button>
            </>
          )}
        </div>
      )}
      <div className={`relative min-h-0 w-full flex-1 overflow-auto bg-[#0a0a0a] ${isImmersive ? 'rounded-none border-0' : 'rounded-xl border border-white/5 shadow-inner'}`}>
        {activeEngine === 'gdrive' ? (
          <GoogleDriveFrame
            url={url}
            isLocked={isLocked}
            isImmersive={isImmersive}
            onToggleFullscreen={onToggleFullscreen}
          />
        ) : activeEngine === 'local' && locallySupported ? (
          <LocalDocumentViewer url={url} extension={extension} />
        ) : (
          <iframe key={`${activeEngine}-${url}`} src={frameUrl} className="h-full w-full border-0 bg-white" title="Xem trước tài liệu" />
        )}
      </div>
    </div>
  );
}
