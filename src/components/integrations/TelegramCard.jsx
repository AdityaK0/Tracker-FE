import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CalendarClock, CheckCircle2, ExternalLink, Send, Unplug } from 'lucide-react';
import { telegramApi, apiErrorMessage } from '../../api/endpoints';
import { toast } from '../ui/Toaster';
import { cn } from '../../utils/cn';

const browserTimezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

function Toggle({ checked, onChange, label, description, icon: Icon, disabled }) {
  return (
    <label className={cn('flex items-start gap-3 py-3 border-b border-[#F2F2F2] last:border-0', disabled ? 'opacity-50' : 'cursor-pointer')}>
      <Icon className="w-4 h-4 text-[#888888] mt-0.5" />
      <div className="flex-1">
        <p className="text-sm text-[#111111]">{label}</p>
        <p className="text-xs text-[#888888]">{description}</p>
      </div>
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={e => onChange(e.target.checked)}
        className="mt-1 w-4 h-4 accent-[#111111]"
      />
    </label>
  );
}

// Connect the user's Telegram chat (one tap via a t.me deep link) and manage bot reminders.
export default function TelegramCard() {
  const qc = useQueryClient();
  const [waiting, setWaiting] = useState(false);   // deep link opened; poll until the bot confirms

  const { data: status, isLoading } = useQuery({
    queryKey: ['telegram-status'],
    queryFn: telegramApi.status,
    refetchInterval: waiting ? 2500 : false,
  });

  useEffect(() => {
    if (waiting && status?.linked) {
      setWaiting(false);
      toast.success('Telegram connected');
      // Reminders should fire in the user's own timezone.
      if (status.link?.timezone === 'UTC' && browserTimezone() !== 'UTC') {
        telegramApi.updateSettings({ timezone: browserTimezone() })
          .then(data => qc.setQueryData(['telegram-status'], data))
          .catch(() => {});
      }
    }
  }, [waiting, status, qc]);

  useEffect(() => {
    if (!waiting) return undefined;
    const stop = setTimeout(() => setWaiting(false), 10 * 60_000);
    return () => clearTimeout(stop);
  }, [waiting]);

  const connect = useMutation({
    mutationFn: () => telegramApi.connect(),
    onSuccess: ({ url }) => {
      window.open(url, '_blank', 'noopener');
      setWaiting(true);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Couldn't start the Telegram connection")),
  });

  const save = useMutation({
    mutationFn: (data) => telegramApi.updateSettings(data),
    onSuccess: (data) => qc.setQueryData(['telegram-status'], data),
    onError: (error) => toast.error(apiErrorMessage(error, "Couldn't save the setting")),
  });

  const disconnect = useMutation({
    mutationFn: () => telegramApi.unlink(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['telegram-status'] });
      toast.success('Telegram disconnected');
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Couldn't disconnect")),
  });

  const link = status?.link;

  return (
    <section className="card p-6" aria-label="Telegram">
      <div className="flex items-start gap-3 mb-4">
        <div className="w-9 h-9 rounded-md bg-[#229ED9] flex items-center justify-center flex-shrink-0">
          <Send className="w-4 h-4 text-white -ml-0.5" />
        </div>
        <div className="flex-1">
          <h3 className="text-sm font-semibold text-[#111111]">Telegram</h3>
          <p className="text-xs text-[#888888]">
            Chat with your tracker: tell the bot what you did, tap to check off habits, get reminders and weekly reviews.
          </p>
        </div>
        {link && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
            <CheckCircle2 className="w-3 h-3" /> Connected
          </span>
        )}
      </div>

      {isLoading ? (
        <p className="text-xs text-[#AAAAAA]">Loading…</p>
      ) : !status?.enabled ? (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2">
          Telegram isn't set up on this server yet. Add <code>TELEGRAM_BOT_TOKEN</code> to the backend's <code>.env</code>.
        </p>
      ) : !link ? (
        <div className="space-y-3">
          <ol className="text-xs text-[#555555] space-y-1 list-decimal list-inside">
            <li>Click <b>Connect Telegram</b>. Telegram opens with @{status.bot_username}.</li>
            <li>Tap <b>Start</b>. That's it: you stay connected until you disconnect.</li>
          </ol>
          <button onClick={() => connect.mutate()} disabled={connect.isPending} className="btn-primary text-sm">
            <Send className="w-3.5 h-3.5" />
            {connect.isPending ? 'Opening Telegram…' : 'Connect Telegram'}
          </button>
          {waiting && (
            <p className="text-xs text-[#888888] flex items-center gap-1.5" role="status">
              <span className="w-2 h-2 rounded-full bg-[#229ED9] animate-pulse" />
              Waiting for you to tap <b>Start</b> in Telegram…
              <button onClick={() => connect.mutate()} className="underline ml-1">Open again</button>
            </p>
          )}
        </div>
      ) : (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F2F2F2]">
            <p className="text-sm text-[#111111]">
              {link.telegram_name || 'Telegram'}{link.telegram_username ? <span className="text-[#888888]"> · @{link.telegram_username}</span> : null}
            </p>
            <a
              href={`https://t.me/${status.bot_username}`}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-[#555555] hover:text-[#111111] inline-flex items-center gap-1"
            >
              Open chat <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <Toggle
            icon={Bell}
            label="Evening reminder"
            description="If habits are still open, the bot nudges you with tap-to-check buttons."
            checked={link.reminders_enabled}
            disabled={save.isPending}
            onChange={(value) => save.mutate({ reminders_enabled: value })}
          />
          <div className="flex items-center gap-3 py-3 border-b border-[#F2F2F2]">
            <span className="w-4" />
            <label htmlFor="tg-reminder-time" className="text-xs text-[#555555] flex-1">Reminder time ({link.timezone})</label>
            <input
              id="tg-reminder-time"
              type="time"
              value={link.reminder_time}
              disabled={!link.reminders_enabled && !link.weekly_review_enabled}
              onChange={e => e.target.value && save.mutate({ reminder_time: e.target.value, timezone: browserTimezone() })}
              className="input-base w-28 py-1 text-xs"
            />
          </div>
          <Toggle
            icon={CalendarClock}
            label="Sunday weekly review"
            description="The AI reviews your week and sends it at your reminder time on Sundays."
            checked={link.weekly_review_enabled}
            disabled={save.isPending}
            onChange={(value) => save.mutate({ weekly_review_enabled: value })}
          />

          <button
            onClick={() => disconnect.mutate()}
            disabled={disconnect.isPending}
            className="mt-4 text-xs text-[#888888] hover:text-red-600 inline-flex items-center gap-1.5"
          >
            <Unplug className="w-3.5 h-3.5" /> Disconnect Telegram
          </button>
        </div>
      )}
    </section>
  );
}
