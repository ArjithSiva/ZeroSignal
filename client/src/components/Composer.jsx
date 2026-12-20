import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertOctagon, Bot, CheckCircle2, ImagePlus, Loader2, Mic, MicOff, Pencil, Send, Sparkles, Wand2, X } from 'lucide-react';
import { toast } from 'sonner';
import { CATEGORIES, LANGUAGES, LANGUAGE_CODES, PRIORITIES, SCENARIOS, allScenarioMessages } from '@zerosignal/shared';
import { api, errorMessage } from '../lib/api.js';
import { encodeWav16k } from '../lib/audio.js';
import { CATEGORY_LABEL } from '../lib/ui.js';
import { Pill, PriorityBadge } from './Badges.jsx';
import Select from './Select.jsx';

const ZONES = {
  none: ['No zone (everyone)', null],
  nagapattinam: ['Nagapattinam, 25 km', { lat: 10.7672, lng: 79.8449, radiusKm: 25, label: 'Nagapattinam coast' }],
  chennai: ['Chennai, 30 km', { lat: 13.0827, lng: 80.2707, radiusKm: 30, label: 'Chennai' }],
  madurai: ['Madurai, 20 km', { lat: 9.9252, lng: 78.1198, radiusKm: 20, label: 'Madurai' }],
};
const EXPIRY = [[15, '15 minutes'], [60, '1 hour'], [360, '6 hours'], [1440, '24 hours']];
const MAX_ATTACHMENT_BYTES = 3.5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const field = 'rounded-lg border border-line bg-canvas px-3 py-2 text-sm outline-none focus:border-primary';

/**
 * Two-step, human-in-the-loop flow: the announcement is analysed (Groq, or the labelled rule-based
 * fallback), a person reviews and may edit every field, and only then is it signed and sent.
 */
export default function Composer({ broadcast, disabled }) {
  const presets = useMemo(() => allScenarioMessages(), []);
  const [raw, setRaw] = useState('');
  const [stage, setStage] = useState('write'); // write | review
  const [busy, setBusy] = useState(false);
  const [analysis, setAnalysis] = useState(null); // { analysisId, analysis, meta }
  const [presetKey, setPresetKey] = useState(null);
  const [form, setForm] = useState({ priority: 'NORMAL', category: 'OTHER', summary: '', recommendedAction: '' });
  const [translateTo, setTranslateTo] = useState(['ta', 'hi', 'te']);
  const [expiry, setExpiry] = useState(60);
  const [zoneKey, setZoneKey] = useState('none');
  const [isAllClear, setIsAllClear] = useState(false);
  const [attachment, setAttachment] = useState(null);
  const [attachmentAlt, setAttachmentAlt] = useState('');
  const [attachmentPreview, setAttachmentPreview] = useState(null);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [attachmentWarning, setAttachmentWarning] = useState('');
  const fileInputRef = useRef(null);
  const [recording, setRecording] = useState(false);
  const [recRef, setRecRef] = useState(null);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => () => {
    if (attachmentPreview) URL.revokeObjectURL(attachmentPreview);
  }, [attachmentPreview]);

  const clearAttachment = () => {
    if (attachmentPreview) URL.revokeObjectURL(attachmentPreview);
    setAttachment(null);
    setAttachmentAlt('');
    setAttachmentPreview(null);
    setAttachmentWarning('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAttachmentChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachmentWarning('');
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setAttachmentWarning('Only JPEG, PNG, or WebP images are allowed.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setAttachmentWarning('Image must be 3.5 MB or smaller.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    if (attachmentPreview) URL.revokeObjectURL(attachmentPreview);
    setAttachmentPreview(previewUrl);
    setAttachmentBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (attachmentAlt.trim()) fd.append('altText', attachmentAlt.trim().slice(0, 200));
      const { data } = await api.post('/media/attachment', fd);
      setAttachment({
        publicId: data.publicId,
        urls: data.urls ?? undefined,
        altText: attachmentAlt.trim().slice(0, 200),
        bytes: data.bytes ?? file.size,
        mimeType: data.mimeType ?? file.type,
        width: data.width ?? null,
        height: data.height ?? null,
      });
    } catch (err) {
      URL.revokeObjectURL(previewUrl);
      setAttachmentPreview(null);
      setAttachment(null);
      if (err?.response?.status === 503) {
        setAttachmentWarning('Media upload is unavailable right now. You can still send this alert without an image.');
      } else {
        setAttachmentWarning(errorMessage(err) || 'Upload failed. You can still send this alert without an image.');
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setAttachmentBusy(false);
    }
  };

  const toggleDictation = async () => {
    if (recording && recRef) {
      recRef.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') {
      toast.warning('Microphone dictation is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const chunks = [];
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = (e) => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      source.connect(proc);
      proc.connect(ctx.destination);
      const stop = async () => {
        clearTimeout(timer);
        proc.disconnect();
        source.disconnect();
        stream.getTracks().forEach((t) => t.stop());
        const total = chunks.reduce((acc, c) => acc + c.length, 0);
        const merged = new Float32Array(total);
        let pos = 0;
        for (const c of chunks) { merged.set(c, pos); pos += c.length; }
        const audioBase64 = encodeWav16k(merged, ctx.sampleRate);
        ctx.close().catch(() => {});
        setRecRef(null);
        try {
          const { data } = await api.post('/ai/asr', { audioBase64, lang: 'en' });
          if (data?.transcript) setRaw((prev) => `${prev ? `${prev} ` : ''}${data.transcript}`);
          else toast.warning('Bhashini ASR is unavailable — type the alert manually.');
        } catch (err) {
          toast.error(errorMessage(err));
        }
      };
      const timer = setTimeout(() => { setRecording(false); stop(); }, 15_000);
      setRecRef({ stop });
      setRecording(true);
    } catch {
      toast.warning('Microphone permission denied.');
    }
  };

  const reset = () => {
    setRaw('');
    setStage('write');
    setAnalysis(null);
    setPresetKey(null);
    setIsAllClear(false);
    clearAttachment();
    setForm({ priority: 'NORMAL', category: 'OTHER', summary: '', recommendedAction: '' });
  };

  const applyPreset = (p) => {
    const en = p.i18n.en;
    setRaw(p.raw);
    setPresetKey(p.key);
    setAnalysis(null);
    setForm({ priority: p.priority, category: p.category, summary: en.summary, recommendedAction: en.action });
    setExpiry(p.priority === 'CRITICAL' ? 360 : 60);
    setZoneKey(p.zone ? 'nagapattinam' : 'none');
    setStage('review');
  };

  const analyze = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/emergency/analyze', { text: raw });
      setAnalysis(data);
      setPresetKey(null);
      setForm({ priority: data.analysis.priority, category: data.analysis.category, summary: data.analysis.summary, recommendedAction: data.analysis.recommendedAction });
      setExpiry(data.analysis.priority === 'CRITICAL' ? 360 : data.analysis.priority === 'HIGH' ? 180 : 60);
      setStage('review');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    setBusy(true);
    try {
      const body = {
        broadcastId: broadcast.id,
        original: raw,
        ...form,
        expiresInMinutes: expiry,
        ...(analysis?.analysisId ? { analysisId: analysis.analysisId } : {}),
        ...(presetKey ? { presetKey } : { translateTo }),
        ...(isAllClear ? { isAllClear: true } : {}),
        ...(attachment?.publicId ? { attachment: { ...attachment, altText: attachmentAlt.trim().slice(0, 200) } } : {}),
        ...(ZONES[zoneKey][1] ? { zone: ZONES[zoneKey][1] } : {}),
      };
      const { data } = await api.post('/emergency', body);
      const d = data.dispatch;
      toast.success(`Sent to ${d.targeted} of ${d.receivers} receiver${d.receivers === 1 ? '' : 's'}${d.notTargeted ? ` (${d.notTargeted} outside the zone)` : ''}`);
      const failed = Object.entries(data.translationStatus ?? {}).filter(([, s]) => s !== 'groq' && s !== 'preset');
      if (failed.length) toast.warning(`Not translated: ${failed.map(([l]) => LANGUAGES[l]?.name ?? l).join(', ')}. Those receivers get English.`);
      if (data.supersedes?.length) toast(`Replaced ${data.supersedes.length} earlier alert${data.supersedes.length > 1 ? 's' : ''}`);
      reset();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const meta = analysis?.meta;
  const crit = form.priority === 'CRITICAL';
  const valid = form.summary.trim().length >= 3 && form.recommendedAction.trim().length >= 3 && raw.trim().length >= 10;

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="mb-1.5 text-xs text-muted">Scenario presets (pre-authored, with reviewed translations)</p>
        <div className="flex flex-wrap gap-1.5">
          {presets.map((p) => (
            <button key={p.key} type="button" disabled={disabled} onClick={() => applyPreset(p)} className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs text-muted hover:border-primary hover:text-primary disabled:opacity-40" title={SCENARIOS[p.scenarioId].title}>
              <Wand2 size={12} aria-hidden /> {p.key.replace(/-/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted">Announcement</span>
        <textarea
          value={raw}
          maxLength={4000}
          rows={stage === 'write' ? 6 : 4}
          disabled={disabled || busy}
          onChange={(e) => {
            setRaw(e.target.value);
            if (presetKey) setPresetKey(null);
          }}
          placeholder="Paste or type the official announcement. It stays in your control: nothing is sent until you review it."
          className={`${field} resize-y`}
        />
        <span className="num self-end text-xs text-muted">{raw.length}/4000</span>
      </label>

      {stage === 'write' && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={analyze} disabled={disabled || busy || raw.trim().length < 10} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 font-display text-sm font-bold text-on-primary disabled:opacity-40">
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Sparkles size={16} aria-hidden />} Analyse and review
          </button>
          <button type="button" onClick={() => setStage('review')} disabled={disabled || raw.trim().length < 10} className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2 text-sm text-muted hover:text-ink disabled:opacity-40">
            <Pencil size={15} aria-hidden /> Fill in manually
          </button>
          <button
            type="button"
            onClick={toggleDictation}
            disabled={disabled || busy}
            aria-pressed={recording}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-2 text-sm transition-colors disabled:opacity-40 ${recording ? 'border-critical bg-critical/10 text-critical' : 'border-line text-muted hover:border-primary hover:text-primary'}`}
          >
            {recording ? <><MicOff size={15} aria-hidden /> Stop recording</> : <><Mic size={15} aria-hidden /> Dictate (15s)</>}
          </button>
        </div>
      )}

      {stage === 'review' && (
        <div className="flex flex-col gap-3 rounded-xl border border-line p-3">
          {meta && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs" role="status">
              <Pill color={meta.fallback ? 'var(--color-warning)' : 'var(--color-accent)'}><Bot size={12} aria-hidden /> {meta.fallback ? 'Rule-based fallback' : `AI · ${meta.model}`}</Pill>
              {analysis.analysis.confidence != null && <Pill>Confidence {Math.round(analysis.analysis.confidence * 100)}%</Pill>}
              {meta.escalatedByRules && <Pill color="var(--color-critical)">Raised to CRITICAL by safety rules</Pill>}
              {meta.fallback && <span className="text-muted">{meta.reason}</span>}
            </div>
          )}
          {presetKey && <Pill color="var(--color-primary)">Preset · authored translations</Pill>}
          <p className="text-xs text-muted">Suggestion only. Check every field; what you send is what is signed.</p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1 text-sm">
              <label htmlFor="composer-priority">Priority</label>
              <Select
                id="composer-priority"
                value={form.priority}
                onChange={(v) => set('priority', v)}
                options={PRIORITIES.map((p) => ({ value: p, label: p }))}
              />
            </div>
            <div className="flex flex-col gap-1 text-sm">
              <label htmlFor="composer-category">Category</label>
              <Select
                id="composer-category"
                value={form.category}
                onChange={(v) => set('category', v)}
                options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
              />
            </div>
          </div>
          <label className="flex flex-col gap-1 text-sm">Headline (what shows on a text-only link)
            <input value={form.summary} maxLength={160} onChange={(e) => set('summary', e.target.value)} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Recommended action
            <input value={form.recommendedAction} maxLength={160} onChange={(e) => set('recommendedAction', e.target.value)} className={field} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1 text-sm">
              <label htmlFor="composer-expiry">Expires after</label>
              <Select
                id="composer-expiry"
                value={expiry}
                onChange={(v) => setExpiry(Number(v))}
                options={EXPIRY.map(([m, l]) => ({ value: m, label: l }))}
              />
            </div>
            <div className="flex flex-col gap-1 text-sm">
              <label htmlFor="composer-zone">Who gets it</label>
              <Select
                id="composer-zone"
                value={zoneKey}
                onChange={(v) => setZoneKey(v)}
                options={Object.entries(ZONES).map(([k, [l]]) => ({ value: k, label: l }))}
              />
            </div>
          </div>
          {!presetKey && (
            <fieldset className="text-sm">
              <legend className="mb-1 text-muted">Translate to</legend>
              <div className="flex flex-wrap gap-3">
                {LANGUAGE_CODES.filter((l) => l !== 'en').map((l) => (
                  <label key={l} className="flex items-center gap-1.5">
                    <input type="checkbox" checked={translateTo.includes(l)} onChange={(e) => setTranslateTo((t) => (e.target.checked ? [...t, l] : t.filter((x) => x !== l)))} className="accent-[var(--color-primary)]" />
                    {LANGUAGES[l].native}
                  </label>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted">If a translation cannot be produced safely (numbers must survive unchanged), that language is skipped and receivers get English.</p>
            </fieldset>
          )}

          <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="composer-attachment" className="text-sm font-medium text-ink">
                Attach hazard photo / map <span className="font-normal text-xs text-muted">(optional, JPEG/PNG/WebP ≤ 3.5 MB)</span>
              </label>
              <input
                ref={fileInputRef}
                id="composer-attachment"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={disabled || busy || attachmentBusy}
                onChange={handleAttachmentChange}
                className="sr-only"
              />
              <button
                type="button"
                disabled={disabled || busy || attachmentBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-medium text-muted transition-colors hover:border-primary hover:text-primary disabled:opacity-40"
              >
                {attachmentBusy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <ImagePlus size={14} aria-hidden />}
                {attachmentBusy ? 'Uploading…' : attachment ? 'Replace image' : 'Choose image'}
              </button>
            </div>
            {attachmentWarning && (
              <p role="alert" className="text-xs text-warning">{attachmentWarning}</p>
            )}
            {attachmentPreview && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                <img
                  src={attachmentPreview}
                  alt={attachmentAlt.trim() || 'Attached hazard photo preview'}
                  className="h-20 w-28 shrink-0 rounded-lg border border-line object-cover"
                />
                <div className="flex flex-1 flex-col gap-1.5">
                  <label className="flex flex-col gap-1 text-xs text-muted">
                    Alt text (shown when images are suppressed on low-bandwidth links)
                    <input
                      type="text"
                      value={attachmentAlt}
                      maxLength={200}
                      onChange={(e) => setAttachmentAlt(e.target.value)}
                      placeholder="Describe the hazard or evacuation route"
                      className={field}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={clearAttachment}
                    className="inline-flex min-h-11 w-fit items-center gap-1 rounded-lg border border-line px-2.5 text-xs text-muted hover:border-critical hover:text-critical"
                  >
                    <X size={13} aria-hidden /> Remove image
                  </button>
                </div>
              </div>
            )}
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-line bg-surface/50 px-3 py-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={isAllClear}
              onChange={(e) => setIsAllClear(e.target.checked)}
              className="size-4 accent-[var(--color-success)]"
            />
            <CheckCircle2 size={16} className={isAllClear ? 'text-success' : 'text-muted'} aria-hidden />
            <span>
              <strong className="font-medium">All Clear resolution</strong>
              <span className="block text-xs text-muted">Marks this broadcast as resolved with a clear confirmation banner on receivers.</span>
            </span>
          </label>

          {crit && (
            <p className="flex items-start gap-2 rounded-lg border border-critical/50 bg-critical/10 p-2.5 text-sm text-critical">
              <AlertOctagon size={16} className="mt-0.5 shrink-0" aria-hidden /> Critical alerts take over every targeted receiver’s screen and are retried until acknowledged or expired.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={send} disabled={disabled || busy || !valid} className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 font-display font-bold disabled:opacity-40 ${crit ? 'bg-critical-fill text-white' : 'bg-primary text-on-primary'}`}>
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Send size={16} aria-hidden />} Sign and send <PriorityBadge priority={form.priority} />
            </button>
            <button type="button" onClick={reset} disabled={busy} className="rounded-xl border border-line px-4 py-2.5 text-sm text-muted hover:text-ink">Start over</button>
          </div>
          {disabled && <p className="text-xs text-warning">Start the broadcast to send alerts.</p>}
        </div>
      )}
    </div>
  );
}
