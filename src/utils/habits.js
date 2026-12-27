// Habit types: check (done / not done), count (reach a number) and duration (reach N minutes).
export const HABIT_KINDS = [
  { value: 'check', label: 'Check' },
  { value: 'count', label: 'Count' },
  { value: 'duration', label: 'Minutes' },
];

export const isMeasurable = (habit) => habit?.kind && habit.kind !== 'check' && Boolean(habit.target);

export function unitLabel(habit) {
  if (!habit) return '';
  if (habit.kind === 'duration') return habit.unit || 'min';
  return habit.unit || '';
}

// "8 glasses", "30 min", or '' for check habits.
export function targetLabel(habit) {
  if (!isMeasurable(habit)) return '';
  return `${habit.target} ${unitLabel(habit)}`.trim();
}

// API payload fields for a habit's type; empty for plain check habits so older payloads stay unchanged.
export function habitTypeFields(habit) {
  if (!habit?.kind || habit.kind === 'check') return {};
  return {
    kind: habit.kind,
    target: Number(habit.target),
    unit: habit.kind === 'duration' ? 'min' : (habit.unit?.trim() || null),
  };
}

export function habitTypeError(habit) {
  if (habit?.kind && habit.kind !== 'check') {
    const target = Number(habit.target);
    if (!Number.isInteger(target) || target < 1) return 'Set a daily target of at least 1';
  }
  return null;
}
