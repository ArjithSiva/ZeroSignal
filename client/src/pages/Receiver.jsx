import OfficialNews from '../components/OfficialNews.jsx';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, ImageOff, Loader2, Radio, Sun, Volume2 } from 'lucide-react';
import { LANGUAGES, LANGUAGE_CODES } from '@zerosignal/shared';
import { toast } from 'sonner';
import { Card, Empty, Pill, Spinner } from '../components/Badges.jsx';
import ReceiverPanel from '../components/ReceiverPanel.jsx';
import ResilienceBar from '../components/ResilienceBar.jsx';
import Select from '../components/Select.jsx';
import { useAuth } from '../context/authContextValue.js';
import { useReceiver } from '../hooks/useReceiver.js';
import { api, errorMessage } from '../lib/api.js';
import { unlockAudio, playAlertTts } from '../lib/audio.js';
import { selectAttachmentUrl } from '../lib/mediaDisplay.js';
import { useWakeLock } from '../lib/wakeLock.js';
import { setPref, usePrefs } from '../lib/prefs.js';
import { clock } from '../lib/ui.js';

/** Demo cities. Choosing one gives the receiver a location so zone-targeted alerts can include or skip it. */
const LOCATIONS = {
  none: ['Not shared', null],
  chennai: ['Chennai', { lat: 13.0827, lng: 80.2707 }],
  madurai: ['Madurai', { lat: 9.9252, lng: 78.1198 }],
  nagapattinam: ['Nagapattinam', { lat: 10.7672, lng: 79.8449 }],
};

function Picker() {
  const nav = useNavigate();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/broadcasts', { params: { limit: 30 } }).then((r) => setRows(r.data.broadcasts)).catch((e) => setError(errorMessage(e)));
  }, []);
  if (error) return <><Card><p role="alert" className="text-critical">{error}</p></Card><OfficialNews /></>;
  if (!rows) return <Spinner label="Finding broadcasts" />;
  const joinable = rows.filter((b) => b.status !== 'ENDED');
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-2xl font-bold">Choose a broadcast to receive</h1>
      <p className="mt-1 text-sm text-muted">Only live or scheduled broadcasts can be joined.</p>
      <OfficialNews />
      <div className="mt-4 flex flex-col gap-2">
        {joinable.length === 0 && <Card><Empty icon={Radio} title="Nothing is live">Ask a broadcaster to start a broadcast to go live.</Empty></Card>}
        {joinable.map((b) => (
          <button key={b.id} type="button" onClick={() => nav(`/receiver/${b.id}`)} className="glass flex items-center justify-between gap-3 rounded-xl p-4 text-left hover:border-primary">
            <span>
              <span className="block font-display font-semibold">{b.title}</span>
              <span className="text-xs text-muted">{b.description || 'No description'}</span>
            </span>
            <Pill color={b.status === 'LIVE' ? 'var(--color-critical)' : 'var(--color-muted)'}>{b.status === 'LIVE' ? 'Live' : 'Scheduled'}</Pill>
          </button>
        ))}
      </div>
    </div>
  );
}

function ConnectedClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return <><span className="size-2 rounded-full bg-success" /> Connected · {clock(now)}</>;
}

function Live({ broadcastId }) {
  const { user, setUser } = useAuth();
  const prefs = usePrefs();
  const [language, setLanguage] = useState(user.preferredLanguage ?? 'en');
  const [place, setPlace] = useState('none');
  const [survivalMode, setSurvivalMode] = useState(false);
  const [ttsLabel, setTtsLabel] = useState(null);
  const id = `r-${user.id.slice(-10)}`;
  const { client, state } = useReceiver({ broadcastId, id, name: user.name, language, location: LOCATIONS[place][1] ?? undefined });
  const latestAlert = state.alerts?.find((a) => !a.superseded && a.verification !== 'rejected') ?? null;
  const activeSignedEntry =
    latestAlert?.signed?.[language] ??
    latestAlert?.signed?.en ??
    state.cached?.signed?.[language] ??
    state.cached?.signed?.en ??
    null;
  const attachmentUrl = selectAttachmentUrl(latestAlert?.attachment, state.tier, survivalMode);
  const hasActiveCritical = Boolean(latestAlert && latestAlert.priority === 'CRITICAL' && !latestAlert.isAllClear);
  const wakeLock = useWakeLock(hasActiveCritical);

  const changeLanguage = async (l) => {
    setLanguage(l);
    client?.setLanguage(l);
    try {
      const { data } = await api.patch('/auth/me', { preferredLanguage: l });
      setUser(data.user);
    } catch {
      /* the choice still applies for this session */
    }
  };

  if (state.status === 'error') {
    return <Card><p role="alert" className="text-critical">{state.error}</p><Link to="/receiver" className="mt-3 inline-block text-primary underline">Choose another broadcast</Link></Card>;
  }

  return (
    <div className="flex flex-col gap-4" onPointerDown={unlockAudio}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="font-display text-2xl font-bold">{state.broadcast?.title ?? 'Joining broadcast'}</h1>
          <p className="flex items-center gap-1.5 text-sm text-muted" role="status">
            {state.status === 'joined' && <ConnectedClock />}
            {(state.status === 'connecting' || state.status === 'idle') && <><Loader2 size={14} className="animate-spin" aria-hidden /> Connecting…</>}
            {state.status === 'reconnecting' && <><Loader2 size={14} className="animate-spin text-warning" aria-hidden /> <span className="text-warning">Connection lost. Reconnecting; alerts you missed will be re-sent.</span></>}
            {state.status === 'ended' && <span className="text-warning">This broadcast has ended.</span>}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted">
          <label htmlFor="receiver-language">Language</label>
          <Select
            id="receiver-language"
            compact
            className="min-w-44"
            value={language}
            onChange={(v) => changeLanguage(v)}
            options={LANGUAGE_CODES.map((c) => ({ value: c, label: `${LANGUAGES[c].native} · ${LANGUAGES[c].name}${LANGUAGES[c].offline ? ' (offline)' : ''}` }))}
          />
          {latestAlert && (
            <button
              type="button"
              onClick={async () => {
                const txt = latestAlert.translations?.[language]?.text || latestAlert.summary || latestAlert.original || '';
                const res = await playAlertTts({ text: txt, lang: language, apiPost: api.post });
                setTtsLabel(res.provider === 'bhashini' ? `Bhashini TTS${res.cached ? ' · cached' : ''}` : res.provider === 'webspeech' ? 'Device voice' : 'Voice unavailable');
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs text-muted hover:border-primary hover:text-primary"
            >
              <Volume2 size={14} aria-hidden /> Read aloud{ttsLabel ? ` · ${ttsLabel}` : ''}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 text-sm text-muted">
          <label htmlFor="receiver-place">Location</label>
          <Select
            id="receiver-place"
            compact
            className="min-w-36"
            value={place}
            onChange={(v) => setPlace(v)}
            title="Lets zone-targeted alerts include or skip you"
            options={Object.entries(LOCATIONS).map(([k, [label]]) => ({ value: k, label }))}
          />
        </div>
        <button type="button" aria-pressed={prefs.speak} onClick={() => { unlockAudio(); setPref({ speak: !prefs.speak }); toast(prefs.speak ? 'Alerts will not be read aloud' : 'New alerts will be read aloud'); }} className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm ${prefs.speak ? 'border-primary text-primary' : 'border-line text-muted'}`}>
          <Volume2 size={15} aria-hidden /> Read aloud
        </button>
        {wakeLock.isSupported && hasActiveCritical && (
          <button
            type="button"
            aria-pressed={wakeLock.enabled}
            onClick={wakeLock.toggle}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${wakeLock.enabled ? 'border-primary bg-primary/10 text-primary' : 'border-line text-muted hover:text-ink'}`}
          >
            <Sun size={14} aria-hidden /> {wakeLock.enabled ? 'Screen awake' : 'Keep screen awake'}
          </button>
        )}
      </div>
      {latestAlert?.isAllClear && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-xl border border-success/50 bg-success/10 px-4 py-3 text-sm text-ink"
        >
          <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-success" aria-hidden />
          <div>
            <p className="font-display font-bold text-success">ALL CLEAR</p>
            <p className="text-xs text-muted">This emergency alert has been resolved by the broadcaster.</p>
          </div>
        </div>
      )}
      {latestAlert?.attachment?.publicId && (
        attachmentUrl ? (
          <figure className="glass overflow-hidden rounded-xl border border-line p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted">Hazard attachment</span>
              {String(state.tier || '').toUpperCase() === '240P' && (
                <Pill color="var(--color-warning)">Low-res (240p)</Pill>
              )}
            </div>
            <img
              src={attachmentUrl}
              alt={latestAlert.attachment.altText || 'Hazard photo attachment'}
              className="max-h-72 w-full rounded-lg border border-line object-cover"
              loading="lazy"
            />
            {latestAlert.attachment.altText && (
              <figcaption className="mt-2 text-xs text-muted">{latestAlert.attachment.altText}</figcaption>
            )}
          </figure>
        ) : (
          <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface/60 px-4 py-3 text-xs text-muted">
            <ImageOff size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden />
            <div>
              <p className="font-medium text-ink">
                Image suppressed ({survivalMode ? 'Survival Mode' : String(state.tier || 'low bandwidth')})
                {latestAlert.attachment.bytes > 0 ? ` · ~${Math.round(latestAlert.attachment.bytes / 1024)} KB saved` : ''}
              </p>
              {latestAlert.attachment.altText && <p className="mt-0.5">{latestAlert.attachment.altText}</p>}
            </div>
          </div>
        )
      )}
      {client && (
        <ResilienceBar
          broadcastId={broadcastId}
          receiverId={id}
          language={language}
          metrics={state.metrics ?? null}
          alertBytes={latestAlert?.bytes ?? undefined}
          signedEntry={activeSignedEntry}
          onSurvivalChange={setSurvivalMode}
          onFlushAck={async (entry) => {
            await client.respond(entry.messageId, entry.status === 'ACK' ? 'RECEIVED' : entry.status);
          }}
        />
      )}
      {client && <ReceiverPanel client={client} state={state} language={language} media={!survivalMode} />}
    </div>
  );
}

export default function Receiver() {
  const { broadcastId } = useParams();
  return broadcastId ? <Live key={broadcastId} broadcastId={broadcastId} /> : <Picker />;
}
