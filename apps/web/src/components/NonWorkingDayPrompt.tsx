import React, { useState, useEffect } from 'react';
import { AlertTriangle, ArrowRight, Check } from 'lucide-react';
import { Holiday } from '@shared/types';
import { getNonWorkingDayReason, getNextWorkingDay } from '@shared/utils/dateUtils';

interface NonWorkingDayPromptProps {
  selectedDate: string;
  workingDays: number[];
  holidays: (Holiday | string)[];
  onDateChange: (newDate: string) => void;
}

export const NonWorkingDayPrompt: React.FC<NonWorkingDayPromptProps> = ({
  selectedDate,
  workingDays,
  holidays,
  onDateChange,
}) => {
  const [promptState, setPromptState] = useState<{
    date: string;
    reason: string;
    dismissed: boolean;
  } | null>(null);

  useEffect(() => {
    if (!selectedDate) {
      setPromptState(null);
      return;
    }

    const reason = getNonWorkingDayReason(selectedDate, workingDays, holidays);
    if (reason) {
      // If date changed to a new non-working day, re-prompt
      setPromptState((prev) => {
        if (prev && prev.date === selectedDate && prev.dismissed) {
          return prev; // User explicitly chose "Keep" for this specific date
        }
        return { date: selectedDate, reason, dismissed: false };
      });
    } else {
      setPromptState(null);
    }
  }, [selectedDate, workingDays, holidays]);

  if (!promptState || promptState.dismissed) return null;

  const nextWorkingDate = getNextWorkingDay(promptState.date, workingDays, holidays);

  const handleMove = () => {
    onDateChange(nextWorkingDate);
    setPromptState(null);
  };

  const handleKeep = () => {
    setPromptState((prev) => (prev ? { ...prev, dismissed: true } : null));
  };

  return (
    <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-lg p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-in fade-in shadow-xs">
      <div className="flex items-start sm:items-center gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
        <div>
          <span className="font-semibold">{promptState.date}</span> is a non-working day ({promptState.reason}).{' '}
          <span className="font-medium text-amber-800">Move to the next working day?</span>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
        <button
          type="button"
          onClick={handleMove}
          className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white font-semibold rounded text-xs transition cursor-pointer flex items-center gap-1 shadow-xs"
          title={`Move to next working day: ${nextWorkingDate}`}
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>Move to {nextWorkingDate}</span>
        </button>
        <button
          type="button"
          onClick={handleKeep}
          className="px-2.5 py-1 bg-white hover:bg-slate-100 active:bg-slate-200 text-slate-700 border border-slate-300 font-medium rounded text-xs transition cursor-pointer flex items-center gap-1"
          title="Keep scheduled on this date anyway"
        >
          <Check className="w-3.5 h-3.5 text-slate-500" />
          <span>Keep</span>
        </button>
      </div>
    </div>
  );
};
