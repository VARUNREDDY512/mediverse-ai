import { useCallback, useEffect, useRef, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import toast from 'react-hot-toast';
import {
  Mic, Square, FileText, Sparkles, RefreshCw, Upload, AlertTriangle, CheckCircle2, Clock,
} from 'lucide-react';
import { aiApi, uploadToS3 } from '@/services/api.js';
import { useAuthStore } from '@/store/authStore.js';
import { SectionHeader } from '@/components/ui/index.jsx';
import { PageTransition, Skeleton } from '@/components/animations/index.jsx';
import { AI_POLL_MS } from '@/utils/constants.js';
import clsx from 'clsx';

const AUDIO_TYPES = {
  'audio/webm': ['.webm'],
  'audio/mpeg': ['.mp3'],
  'audio/mp3':  ['.mp3'],
  'audio/wav':  ['.wav'],
  'audio/mp4':  ['.mp4', '.m4a'],
  'audio/ogg':  ['.ogg'],
};

const LANGUAGES = [
  { code: 'auto', label: 'Auto-detect' },
  { code: 'en',   label: 'English' },
  { code: 'hi',   label: 'Hindi' },
  { code: 'ta',   label: 'Tamil' },
  { code: 'te',   label: 'Telugu' },
  { code: 'kn',   label: 'Kannada' },
  { code: 'ml',   label: 'Malayalam' },
  { code: 'mr',   label: 'Marathi' },
  { code: 'gu',   label: 'Gujarati' },
  { code: 'bn',   label: 'Bengali' },
  { code: 'pa',   label: 'Punjabi' },
  { code: 'or',   label: 'Odia' },
  { code: 'ur',   label: 'Urdu' },
];

const SEVERITY_STYLES = {
  high:   'bg-red-500/15 text-red-400 border-red-500/30',
  medium: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  low:    'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
};

function TranscriptionPanel() {
  const [file, setFile] = useState(null);
  const [language, setLanguage] = useState('auto');
  const [uploadPct, setUploadPct] = useState(0);
  const [status, setStatus] = useState('idle'); // idle | uploading | processing | complete | failed
  const [jobId, setJobId] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [previewUrl, setPreviewUrl] = useState(null);
  const pollRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const stopRecordingResources = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => () => {
    stopPolling();
    stopRecordingResources();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function setSelectedFile(selected) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(selected);
    setPreviewUrl(selected ? URL.createObjectURL(selected) : null);
    setResult(null);
    setError(null);
    setStatus('idle');
    setUploadPct(0);
  }

  const onDrop = useCallback((accepted) => {
    const selected = accepted[0];
    if (!selected) return;
    setSelectedFile(selected);
  }, [previewUrl]);

  async function startRecording() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      const msg = 'Live microphone recording is not supported in this browser.';
      setError(msg);
      toast.error(msg);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/ogg')
          ? 'audio/ogg'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const finalMime = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0];
        const ext = finalMime === 'audio/ogg' ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const recordedFile = new File(
          [blob],
          `live-recording-${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`,
          { type: finalMime }
        );
        stopRecordingResources();
        setRecording(false);
        setSelectedFile(recordedFile);
        toast.success('Recording saved — click "Transcribe Audio" to process.');
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecSeconds(0);
      timerRef.current = setInterval(() => setRecSeconds((s) => s + 1), 1000);
    } catch (err) {
      stopRecordingResources();
      setRecording(false);
      const msg = err?.message ?? 'Microphone permission denied.';
      setError(msg);
      toast.error(msg);
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }

  const formatTimer = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: AUDIO_TYPES,
    maxSize: 50 * 1024 * 1024,
    multiple: false,
    onDropRejected: (r) => toast.error(r[0]?.errors?.[0]?.message ?? 'Audio file rejected'),
  });

  function startPolling(transcriptionId) {
    stopPolling();
    const poll = async () => {
      try {
        const res = await aiApi.transcribeResult(transcriptionId);
        const data = res.data?.data;
        if (data?.scan_status === 'complete' && data?.result) {
          stopPolling();
          setResult(data);
          setStatus('complete');
          toast.success('Transcription complete');
        } else if (data?.scan_status === 'failed') {
          stopPolling();
          setResult(data);
          setStatus('failed');
          setError(data?.result?.transcript ?? 'Transcription failed or requires manual review.');
        }
      } catch {
        // Keep polling on transient error
      }
    };
    poll();
    pollRef.current = setInterval(poll, AI_POLL_MS);
  }

  async function handleTranscribe() {
    if (!file) return;
    setError(null);
    setResult(null);
    setStatus('uploading');
    setUploadPct(0);

    try {
      const mimeType = file.type || 'audio/webm';
      const urlRes = await aiApi.transcriptionUploadUrl({
        mimeType,
        fileSizeBytes: file.size,
      });
      const { transcriptionId, uploadUrl } = urlRes.data.data;
      setJobId(transcriptionId);

      await uploadToS3(uploadUrl, file, (pct) => setUploadPct(pct));
      await aiApi.startTranscription(transcriptionId, { language });

      setStatus('processing');
      toast.success('Audio queued for transcription');
      startPolling(transcriptionId);
    } catch (err) {
      setStatus('failed');
      const msg = err?.response?.data?.error ?? err?.message ?? 'Failed to start transcription';
      setError(msg);
      toast.error(msg);
    }
  }

  const transcript = result?.result;

  return (
    <div className="space-y-5">
      <div className="glass-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(0,212,255,0.12)', color: 'var(--accent-cyan)' }}>
              <Mic size={18} />
            </div>
            <div>
              <h2 className="font-display font-semibold text-base" style={{ color: 'var(--text-primary)' }}>
                Consultation Audio Transcription
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Upload consultation audio (webm, mp3, wav, mp4, ogg · max 50 MB)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs" style={{ color: 'var(--text-muted)' }}>Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="rounded-lg px-2.5 py-1.5 text-xs outline-none border"
              style={{
                background: 'var(--bg-surface2)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
              }}
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap p-3.5 rounded-xl border"
          style={{ background: 'var(--bg-surface2)', borderColor: recording ? 'rgba(248,113,113,0.5)' : 'var(--border)' }}>
          <div className="flex items-center gap-2.5">
            <span className={clsx('w-2.5 h-2.5 rounded-full', recording ? 'bg-red-500 animate-pulse' : 'bg-cyan-400')} />
            <p className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
              {recording ? `Recording live… ${formatTimer(recSeconds)}` : 'Or record a live audio clip directly from your microphone'}
            </p>
          </div>
          {recording ? (
            <button
              type="button"
              onClick={stopRecording}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-red-500/20 text-red-400 border border-red-500/40 flex items-center gap-1.5"
            >
              <Square size={12} fill="currentColor" />
              Stop Recording
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              disabled={status === 'uploading' || status === 'processing'}
              className="btn-ghost text-xs flex items-center gap-1.5 border disabled:opacity-50"
              style={{ borderColor: 'var(--border-bright)' }}
            >
              <Mic size={13} />
              Record Live Audio
            </button>
          )}
        </div>

        {previewUrl && !recording && (
          <div className="p-3 rounded-xl border space-y-1.5"
            style={{ background: 'var(--bg-surface2)', borderColor: 'var(--border)' }}>
            <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              Audio preview
            </p>
            <audio controls src={previewUrl} className="w-full h-9" />
          </div>
        )}

        <div
          {...getRootProps()}
          className={clsx(
            'rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition-all',
            isDragActive ? 'scale-[1.01]' : ''
          )}
          style={{
            borderColor: isDragActive ? 'var(--accent-cyan)' : 'var(--border-bright)',
            background: isDragActive ? 'rgba(0,212,255,0.06)' : 'var(--bg-surface2)',
          }}
        >
          <input {...getInputProps()} />
          <Upload size={26} className="mx-auto mb-2.5" style={{ color: 'var(--accent-cyan)' }} />
          {file ? (
            <div>
              <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{file.name}</p>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                {(file.size / (1024 * 1024)).toFixed(2)} MB · Click or drop to replace
              </p>
            </div>
          ) : (
            <div>
              <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                Drop an audio file here, or click to browse
              </p>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                Uses Whisper (local / API) or Sarvam AI for Indian languages
              </p>
            </div>
          )}
        </div>

        {status === 'uploading' && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
              <span>Uploading to storage…</span>
              <span>{uploadPct}%</span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-surface2)' }}>
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${uploadPct}%`, background: 'linear-gradient(90deg, #0B5ED7, #00D4FF)' }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {jobId ? `Job ID: ${jobId}` : 'Requires a patient medical record in the database.'}
          </p>
          <button
            onClick={handleTranscribe}
            disabled={!file || status === 'uploading' || status === 'processing'}
            className="btn-primary text-sm disabled:opacity-50"
          >
            {status === 'uploading' ? 'Uploading…'
              : status === 'processing' ? 'Transcribing…'
              : 'Transcribe Audio'}
          </button>
        </div>
      </div>

      {status === 'processing' && (
        <div className="glass-card p-6 flex items-center gap-3">
          <Clock size={18} className="animate-pulse" style={{ color: 'var(--accent-cyan)' }} />
          <div>
            <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
              Transcription in progress…
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Checking status every {AI_POLL_MS / 1000}s
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="glass-card p-4 border flex items-start gap-3"
          style={{ borderColor: 'rgba(248,113,113,0.4)' }}>
          <AlertTriangle size={18} className="text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      {transcript && status === 'complete' && (
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={18} className="text-emerald-400" />
              <h3 className="font-display font-semibold text-base" style={{ color: 'var(--text-primary)' }}>
                Transcript Ready
              </h3>
            </div>
            <div className="flex items-center gap-2 text-xs">
              {transcript.language && (
                <span className="badge badge-cyan">Lang: {transcript.language}</span>
              )}
              {result?.model_used && (
                <span className="badge badge-blue">{result.model_used}</span>
              )}
              {result?.confidence != null && (
                <span className="badge badge-cyan">{Math.round(Number(result.confidence) * 100)}% conf</span>
              )}
            </div>
          </div>

          <div className="p-4 rounded-xl text-sm whitespace-pre-wrap leading-relaxed"
            style={{ background: 'var(--bg-surface2)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}>
            {transcript.transcript ?? JSON.stringify(transcript, null, 2)}
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryPanel() {
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [summaryRow, setSummaryRow] = useState(null);
  const [message, setMessage] = useState(null);
  const pollRef = useRef(null);

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const fetchSummary = useCallback(async ({ silent = false } = {}) => {
    if (!user?.id) return null;
    if (!silent) setLoading(true);
    try {
      const res = await aiApi.getSummary(user.id);
      const data = res.data?.data ?? null;
      setSummaryRow(data);
      setMessage(null);
      return data;
    } catch (err) {
      if (err?.response?.status === 404) {
        if (!silent) setSummaryRow(null);
        setMessage('No AI summary generated yet. Click "Regenerate Summary" to create one.');
      } else if (!silent) {
        setMessage(err?.response?.data?.error ?? 'Could not load AI summary.');
      }
      return null;
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchSummary();
    return () => stopPolling();
  }, [fetchSummary]);

  async function handleRegenerate() {
    if (!user?.id) return;
    setRegenerating(true);
    setMessage('Summary job queued — waiting for AI worker…');
    const prevCreatedAt = summaryRow?.created_at ?? null;

    try {
      await aiApi.regenerateSummary(user.id);
      toast.success('Summary generation queued');

      stopPolling();
      let attempts = 0;
      pollRef.current = setInterval(async () => {
        attempts += 1;
        const latest = await fetchSummary({ silent: true });
        if (latest && latest.created_at !== prevCreatedAt) {
          stopPolling();
          setRegenerating(false);
          toast.success('AI summary updated');
        } else if (attempts >= 20) {
          stopPolling();
          setRegenerating(false);
          setMessage('Still processing in the background. Click Refresh in a moment.');
        }
      }, AI_POLL_MS);
    } catch (err) {
      setRegenerating(false);
      const msg = err?.response?.data?.error ?? 'Failed to queue summary generation';
      setMessage(msg);
      toast.error(msg);
    }
  }

  const output = summaryRow?.result;

  return (
    <div className="space-y-5">
      <div className="glass-card p-6 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: 'rgba(11,94,215,0.16)', color: 'var(--accent-cyan)' }}>
            <Sparkles size={18} />
          </div>
          <div>
            <h2 className="font-display font-semibold text-base" style={{ color: 'var(--text-primary)' }}>
              AI Record Summary
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Uses Ollama (local Llama 3.1) → Gemini Flash → Claude Sonnet
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchSummary()}
            disabled={loading || regenerating}
            className="btn-ghost text-sm flex items-center gap-1.5"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            onClick={handleRegenerate}
            disabled={regenerating}
            className="btn-primary text-sm flex items-center gap-1.5 disabled:opacity-50"
          >
            <Sparkles size={14} />
            {regenerating ? 'Generating…' : 'Regenerate Summary'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : output ? (
        <div className="space-y-4">
          <div className="glass-card p-6 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="font-display font-semibold text-sm uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}>
                Clinical Summary
              </h3>
              <div className="flex items-center gap-2 text-xs">
                {summaryRow?.model_used && (
                  <span className="badge badge-blue">{summaryRow.model_used}</span>
                )}
                {summaryRow?.created_at && (
                  <span style={{ color: 'var(--text-muted)' }}>
                    {new Date(summaryRow.created_at).toLocaleString()}
                  </span>
                )}
              </div>
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
              {output.summary ?? 'No summary text returned.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass-card p-5 space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Key Diagnoses
              </h4>
              {output.keyDiagnoses?.length ? (
                <div className="flex flex-wrap gap-2">
                  {output.keyDiagnoses.map((d, i) => (
                    <span key={i} className="badge badge-cyan">{d}</span>
                  ))}
                </div>
              ) : (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>None recorded</p>
              )}
            </div>

            <div className="glass-card p-5 space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Current Medications
              </h4>
              {output.currentMedications?.length ? (
                <div className="space-y-1.5">
                  {output.currentMedications.map((m, i) => (
                    <div key={i} className="text-xs flex items-center justify-between gap-2 p-2 rounded-lg"
                      style={{ background: 'var(--bg-surface2)', color: 'var(--text-primary)' }}>
                      <span className="font-medium">{m.name}</span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        {[m.dosage, m.frequency].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>None recorded</p>
              )}
            </div>
          </div>

          {output.flags?.length > 0 && (
            <div className="glass-card p-5 space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Clinical Flags
              </h4>
              <div className="space-y-2">
                {output.flags.map((flag, i) => (
                  <div
                    key={i}
                    className={clsx(
                      'p-3 rounded-xl border text-xs flex items-start justify-between gap-3',
                      SEVERITY_STYLES[flag.severity] ?? SEVERITY_STYLES.low
                    )}
                  >
                    <div>
                      <p className="font-semibold capitalize">{flag.type}</p>
                      <p className="opacity-90 mt-0.5">{flag.description}</p>
                    </div>
                    <span className="uppercase font-mono text-[10px]">{flag.severity}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {output.allergyMentions?.length > 0 && (
            <div className="glass-card p-5 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Allergy Mentions
              </h4>
              <div className="flex flex-wrap gap-2">
                {output.allergyMentions.map((a, i) => (
                  <span key={i} className="badge bg-red-500/15 text-red-400 border border-red-500/30">{a}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="glass-card p-10 text-center space-y-2">
          <FileText size={28} className="mx-auto" style={{ color: 'var(--text-muted)' }} />
          <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
            {message ?? 'No summary available yet'}
          </p>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Summaries are generated from your medical record versions by the AI worker.
          </p>
        </div>
      )}
    </div>
  );
}

export default function AIToolsPage() {
  const [tab, setTab] = useState('transcription');

  return (
    <PageTransition className="page-section max-w-3xl space-y-6">
      <SectionHeader
        title="AI Tools"
        subtitle="Consultation audio transcription & automated record summarization"
      />

      <div className="inline-flex p-1 rounded-xl border gap-1"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
        {[
          { id: 'transcription', label: 'Audio Transcription', icon: Mic },
          { id: 'summary',       label: 'AI Summary',          icon: Sparkles },
        ].map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={clsx(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
                active ? 'text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              )}
              style={active ? {
                background: 'linear-gradient(135deg, #0B5ED7, #00D4FF)',
              } : undefined}
            >
              <Icon size={15} />
              {label}
            </button>
          );
        })}
      </div>

      {tab === 'transcription' ? <TranscriptionPanel /> : <SummaryPanel />}
    </PageTransition>
  );
}
