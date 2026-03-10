import React, { useMemo, useState } from 'react';
import { Screen } from '../types';
import { Icon } from '../components/Icon';
import { addGlucoseReading, addJournalEntry } from '../lib/userLocalData';

interface Props {
  onNavigate: (screen: Screen) => void;
  userId?: string;
  selectedPetId?: string;
}

function getStatus(value: number): 'Low' | 'Normal' | 'High' {
  if (value < 70) {
    return 'Low';
  }
  if (value > 120) {
    return 'High';
  }
  return 'Normal';
}

function getInsight(status: 'Low' | 'Normal' | 'High'): string {
  if (status === 'Low') {
    return 'Glucose is below expected range. Retest after a short rest and monitor behavior closely.';
  }
  if (status === 'High') {
    return 'Glucose is above normal range. Recheck hydration and monitor follow-up readings over the next 24 hours.';
  }
  return 'Glucose is within the normal range. Keep following current routines and continue regular scans.';
}

export const ScanResults: React.FC<Props> = ({ onNavigate, userId, selectedPetId }) => {
  const [savedState, setSavedState] = useState<'initial' | 'saving' | 'saved'>('initial');

  const glucoseValue = useMemo(() => {
    const min = 75;
    const max = 125;
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }, []);

  const status = getStatus(glucoseValue);
  const insight = getInsight(status);

  const handleAction = () => {
    if (savedState === 'initial') {
      setSavedState('saving');

      setTimeout(() => {
        if (userId) {
          addGlucoseReading(userId, {
            userId,
            petId: selectedPetId,
            value: glucoseValue,
            status,
            source: 'scan'
          });

          addJournalEntry(userId, {
            userId,
            petId: selectedPetId,
            title: 'Biomarker Scan',
            category: 'Health',
            mood: status === 'High' ? 'Anxious' : 'As usual',
            note: `Glucose result: ${glucoseValue} mg/dL (${status}). ${insight}`
          });
        }

        setSavedState('saved');
      }, 800);
      return;
    }

    onNavigate(Screen.JOURNAL_HISTORY);
  };

  const ringOffset = Math.max(0, 251 - ((glucoseValue - 50) / 110) * 251);

  return (
    <div className="w-full h-full bg-[#f5f8f8] dark:bg-[#102222] flex flex-col relative overflow-hidden transition-colors duration-200 font-sans">
      <header className="flex items-center justify-between px-6 pt-12 pb-4 sticky top-0 z-10 bg-[#f5f8f8]/90 dark:bg-[#102222]/90 backdrop-blur-sm">
        <button
          onClick={() => onNavigate(Screen.BIOMARKER_SCAN)}
          aria-label="Go back"
          className="p-2 -ml-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
        >
          <Icon name="arrow_back_ios_new" className="text-2xl text-gray-800 dark:text-white" />
        </button>
        <h1 className="text-xl font-bold text-gray-900 dark:text-white">Scan Results & Insights</h1>
        <div className="w-8" />
      </header>

      <main className="flex-1 px-6 pb-24 overflow-y-auto no-scrollbar">
        <div className="flex flex-col items-center mt-4 mb-8">
          <h2 className="text-2xl font-bold text-indigo-900 dark:text-indigo-300 mb-6">Glucose Level</h2>

          <div className="relative w-64 h-64 flex items-center justify-center">
            <svg className="w-full h-full" viewBox="0 0 100 100">
              <circle
                className="stroke-gray-200 dark:stroke-gray-700 fill-none"
                strokeWidth="12"
                strokeLinecap="round"
                cx="50"
                cy="50"
                r="40"
                transform="rotate(-90 50 50)"
              />
              <circle
                className="stroke-teal-500 fill-none"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray="251"
                strokeDashoffset={ringOffset}
                cx="50"
                cy="50"
                r="40"
                transform="rotate(-90 50 50)"
              >
                <animate attributeName="stroke-dashoffset" from="251" to={String(ringOffset)} dur="1.5s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.4 0 0.2 1" />
              </circle>
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center mt-4">
              <div className="flex items-baseline">
                <span className="text-6xl font-bold text-indigo-900 dark:text-white tracking-tight">{glucoseValue}</span>
                <span className="text-sm font-medium text-gray-500 dark:text-gray-400 ml-1">mg/dL</span>
              </div>
              <span className="text-lg font-bold text-primary mt-1">{status}</span>
            </div>
          </div>
          <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Detected just now</p>
        </div>

        <div className="bg-white dark:bg-[#1F2937] rounded-2xl p-6 shadow-lg shadow-gray-100/50 dark:shadow-none border border-gray-100 dark:border-gray-700">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-indigo-900 dark:text-indigo-300 flex items-center gap-2">
              <Icon name="auto_awesome" className="text-indigo-500 text-xl" />
              AI Interpretation
            </h3>
            <span className="text-xs bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300 px-2 py-1 rounded-full font-medium">New</span>
          </div>

          <p className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed">{insight}</p>

          <div className="mt-4 rounded-xl bg-teal-50/70 dark:bg-teal-900/20 p-3 text-xs text-teal-800 dark:text-teal-200">
            Tip for new users: tap <strong>Save to Journal</strong> so this result appears in Journal History, Weekly Report, and Health Trends.
          </div>
        </div>
      </main>

      <div className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-[#f5f8f8] via-[#f5f8f8] to-transparent dark:from-[#102222] dark:via-[#102222] z-20 pointer-events-none flex justify-center pb-8">
        <div className="w-full max-w-md pointer-events-auto">
          <button
            onClick={handleAction}
            disabled={savedState === 'saving'}
            className={`w-full font-bold py-4 px-6 rounded-2xl shadow-lg transform transition-all duration-300 active:scale-95 flex items-center justify-center gap-2 group ${
              savedState === 'saved'
                ? 'bg-indigo-900 hover:bg-indigo-800 text-white shadow-indigo-500/20'
                : 'bg-primary hover:bg-teal-600 text-white shadow-teal-500/20'
            } ${savedState === 'saving' ? 'opacity-90 cursor-wait' : ''}`}
          >
            {savedState === 'saving' ? (
              <span className="flex items-center gap-2">Saving...</span>
            ) : (
              <>
                <Icon
                  name={savedState === 'saved' ? 'view_agenda' : 'save_alt'}
                  className={`transition-transform ${savedState !== 'saved' ? 'group-hover:rotate-12' : ''}`}
                />
                <span>{savedState === 'saved' ? 'View Journal History' : 'Save to Journal'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
