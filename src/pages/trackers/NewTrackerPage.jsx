import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, PenLine, Sparkles } from 'lucide-react';
import { useAIConfig } from '../../hooks/useAIConfig';
import { cn } from '../../utils/cn';

function Choice({ to, icon: Icon, title, description, disabled, note }) {
  const body = (
    <>
      <div className="w-9 h-9 bg-[#111111] flex items-center justify-center mb-4" style={{ borderRadius: '4px' }}>
        <Icon className="w-4 h-4 text-white" />
      </div>
      <p className="text-sm font-black uppercase tracking-tight text-[#111111]" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
        {title}
      </p>
      <p className="text-sm text-[#555555] mt-1.5 leading-relaxed">{description}</p>
      {note && <p className="text-xs text-zinc-400 mt-3">{note}</p>}
    </>
  );
  if (disabled) {
    return <div className="card p-5 opacity-50 cursor-not-allowed" aria-disabled="true">{body}</div>;
  }
  return <Link to={to} className={cn('card-hover p-5 block')}>{body}</Link>;
}

export default function NewTrackerPage() {
  const navigate = useNavigate();
  const { enabled, isLoading } = useAIConfig();

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-8">
        <button onClick={() => navigate('/trackers')} className="btn-ghost p-2" aria-label="Back to trackers">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="page-title">New Tracker</h1>
          <p className="text-xs text-zinc-400 mt-0.5">Choose how you want to set it up</p>
        </div>
      </div>

      <motion.div
        className="grid sm:grid-cols-2 gap-4"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <Choice
          to="/trackers/new/manual"
          icon={PenLine}
          title="Create manually"
          description="Pick a name, a duration and your daily habits yourself."
        />
        <Choice
          to="/trackers/new/ai"
          icon={Sparkles}
          title="Create with AI"
          description="Describe your goal. The assistant asks about your routine, then drafts a tracker for you to review."
          disabled={isLoading || !enabled}
          note={!isLoading && !enabled ? "AI isn't set up on this server yet." : null}
        />
      </motion.div>
    </div>
  );
}
