import React, { useMemo } from 'react';
import { Screen, Pet } from '../types';
import { Icon } from '../components/Icon';
import { getGlucoseReadings, getJournalEntries } from '../lib/userLocalData';

interface Props {
  onNavigate: (screen: Screen) => void;
  selectedPetId?: string;
  pets: Pet[];
  userId?: string;
}

const FALLBACK_PET: Pet = {
  id: 'fallback',
  name: 'My Pet',
  breed: 'Pet',
  status: 'Healthy',
  type: 'Dog'
};

function isWithinDays(isoDate: string, days: number): boolean {
  const ts = new Date(isoDate).getTime();
  const now = Date.now();
  return now - ts <= days * 24 * 60 * 60 * 1000;
}

function computeWellnessScore(latestGlucose?: number, journalCount = 0): number | null {
  if (latestGlucose === undefined) {
    return null;
  }

  const glucosePenalty = Math.min(35, Math.abs(latestGlucose - 100));
  const journalBoost = Math.min(10, journalCount * 2);
  const score = Math.max(40, Math.min(99, 90 - glucosePenalty + journalBoost));
  return Math.round(score);
}

export const PetDetailedDashboard: React.FC<Props> = ({ onNavigate, selectedPetId, pets, userId }) => {
  const currentPet = pets.find((pet) => pet.id === selectedPetId) || pets[0] || FALLBACK_PET;

  const readings = useMemo(
    () => getGlucoseReadings(userId, currentPet.id),
    [userId, currentPet.id]
  );

  const journalEntries = useMemo(
    () => getJournalEntries(userId, currentPet.id),
    [userId, currentPet.id]
  );

  const latestReading = readings[0];
  const recentScans = readings.filter((item) => isWithinDays(item.capturedAt, 7));
  const recentEntries = journalEntries.filter((item) => isWithinDays(item.createdAt, 7));
  const avgGlucose = recentScans.length
    ? Math.round(recentScans.reduce((total, item) => total + item.value, 0) / recentScans.length)
    : null;
  const wellnessScore = computeWellnessScore(latestReading?.value, recentEntries.length);

  const hasHistory = readings.length > 0 || journalEntries.length > 0;

  return (
    <div className="h-full w-full bg-[#F5F8F8] dark:bg-[#102222] flex flex-col relative overflow-hidden text-gray-800 dark:text-gray-100 font-sans transition-colors duration-200">
      <div className="h-12 px-6 flex justify-between items-center z-20 bg-[#F5F8F8] dark:bg-[#102222] flex-shrink-0">
        <span className="font-bold text-sm tracking-wide">9:41</span>
        <div className="flex gap-2 text-sm">
          <Icon name="signal_cellular_alt" size={18} />
          <Icon name="wifi" size={18} />
          <Icon name="battery_full" size={18} />
        </div>
      </div>

      <header className="px-6 py-4 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => onNavigate(Screen.MANAGE_PETS)}>
          <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-white dark:border-gray-700 shadow-sm bg-gray-100 dark:bg-gray-800 flex-shrink-0">
            {currentPet.image ? (
              <img src={currentPet.image} alt={currentPet.name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Icon name="pets" size={24} className="text-gray-400" />
              </div>
            )}
          </div>

          <div className="flex flex-col">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-0.5">Selected Pet</span>
            <div className="flex items-center gap-1 text-left">
              <h1 className="text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">{currentPet.name}</h1>
              <Icon name="expand_more" className="text-gray-400 mt-1" />
            </div>
          </div>
        </div>

        <button
          aria-label="Notifications"
          onClick={() => onNavigate(Screen.NOTIFICATIONS)}
          className="h-11 w-11 rounded-full bg-white dark:bg-[#1F2937] flex items-center justify-center text-gray-600 dark:text-gray-300 hover:text-primary transition-colors shadow-soft border border-gray-100 dark:border-gray-700 relative active:scale-95"
        >
          <Icon name="notifications" size={22} />
        </button>
      </header>

      <main className="flex-1 overflow-y-auto px-6 pb-32 pt-2 no-scrollbar">
        {!hasHistory && (
          <section className="mb-5 bg-white dark:bg-[#1F2937] rounded-3xl p-5 shadow-soft border border-teal-100/70 dark:border-teal-900/40">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0ABAB5]/10 text-[#0ABAB5] flex items-center justify-center shrink-0">
                <Icon name="waving_hand" size={20} />
              </div>
              <div className="flex-1">
                <h2 className="text-base font-extrabold text-gray-900 dark:text-white">Welcome, new pet parent</h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  We do not preload fake history. Your dashboard will fill in after your first actions.
                </p>
              </div>
            </div>
            <ol className="mt-4 space-y-2 text-sm text-gray-700 dark:text-gray-300">
              <li className="flex items-start gap-2"><span className="font-bold text-[#0ABAB5]">1.</span> Connect your device.</li>
              <li className="flex items-start gap-2"><span className="font-bold text-[#0ABAB5]">2.</span> Run your first biomarker scan.</li>
              <li className="flex items-start gap-2"><span className="font-bold text-[#0ABAB5]">3.</span> Add a short journal note.</li>
            </ol>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                onClick={() => onNavigate(Screen.CONNECT_DEVICE)}
                className="rounded-xl px-3 py-2 bg-white dark:bg-[#102222] border border-gray-200 dark:border-gray-700 text-sm font-bold"
              >
                Connect Device
              </button>
              <button
                onClick={() => onNavigate(Screen.BIOMARKER_SCAN)}
                className="rounded-xl px-3 py-2 bg-[#0ABAB5] text-white text-sm font-bold"
              >
                Start Scan
              </button>
            </div>
          </section>
        )}

        <section className="mb-5 bg-white dark:bg-[#1F2937] rounded-3xl p-5 shadow-soft">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Today Snapshot</h2>
            <button
              onClick={() => onNavigate(Screen.HEALTH_TRENDS)}
              className="text-xs font-bold text-[#0ABAB5] hover:text-teal-600"
            >
              View Trends
            </button>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-gray-50 dark:bg-gray-800/60 rounded-2xl p-3">
              <p className="text-[10px] uppercase font-bold text-gray-400">Latest Glucose</p>
              <p className="text-lg font-extrabold mt-1 text-gray-900 dark:text-white">
                {latestReading ? `${latestReading.value}` : '--'}
                <span className="text-xs ml-1 text-gray-400">mg/dL</span>
              </p>
            </div>
            <div className="bg-gray-50 dark:bg-gray-800/60 rounded-2xl p-3">
              <p className="text-[10px] uppercase font-bold text-gray-400">7d Avg</p>
              <p className="text-lg font-extrabold mt-1 text-gray-900 dark:text-white">
                {avgGlucose !== null ? avgGlucose : '--'}
              </p>
            </div>
            <div className="bg-gray-50 dark:bg-gray-800/60 rounded-2xl p-3">
              <p className="text-[10px] uppercase font-bold text-gray-400">Wellness</p>
              <p className="text-lg font-extrabold mt-1 text-gray-900 dark:text-white">
                {wellnessScore !== null ? `${wellnessScore}%` : '--'}
              </p>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-4">
          <button
            onClick={() => onNavigate(Screen.WEEKLY_REPORT)}
            className="text-left bg-white dark:bg-[#1F2937] rounded-3xl p-4 shadow-soft"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-sm text-gray-900 dark:text-white">Weekly Report</h3>
              <Icon name="arrow_forward" size={16} className="text-gray-400" />
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400">Scans in 7 days: {recentScans.length}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">Journal logs: {recentEntries.length}</p>
          </button>

          <button
            onClick={() => onNavigate(Screen.JOURNAL_HISTORY)}
            className="text-left bg-white dark:bg-[#1F2937] rounded-3xl p-4 shadow-soft"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-sm text-gray-900 dark:text-white">Recent Journal</h3>
              <Icon name="arrow_forward" size={16} className="text-gray-400" />
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-4">
              {journalEntries[0]?.note || 'No journal entries yet. Add your first note to build your pet history.'}
            </p>
          </button>
        </section>
      </main>
    </div>
  );
};
