import React, { useMemo, useState } from 'react';
import { Screen, Pet } from '../types';
import { Icon } from '../components/Icon';
import { getGlucoseReadings } from '../lib/userLocalData';

interface Props {
  onNavigate: (screen: Screen) => void;
  selectedPet?: Pet;
  userId?: string;
}

function isWithinDays(isoDate: string, days: number): boolean {
  return Date.now() - new Date(isoDate).getTime() <= days * 24 * 60 * 60 * 1000;
}

function average(values: number[]): number | null {
  if (!values.length) {
    return null;
  }
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

export const HealthTrends: React.FC<Props> = ({ onNavigate, selectedPet, userId }) => {
  const [timeRange, setTimeRange] = useState<'7d' | '30d'>('7d');
  const petId = selectedPet?.id;

  const allReadings = useMemo(
    () => getGlucoseReadings(userId, petId),
    [userId, petId]
  );

  const filteredReadings = useMemo(() => {
    const days = timeRange === '7d' ? 7 : 30;
    return allReadings.filter((item) => isWithinDays(item.capturedAt, days));
  }, [allReadings, timeRange]);

  const avgGlucose = average(filteredReadings.map((item) => item.value));
  const latest = filteredReadings[0];
  const oldest = filteredReadings[filteredReadings.length - 1];
  const delta = latest && oldest ? latest.value - oldest.value : null;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden pb-10 bg-[#f5f8f8] dark:bg-[#102222] text-slate-900 dark:text-slate-100 min-h-screen transition-colors duration-200 font-sans">
      <header className="flex items-center p-4 pt-6 justify-between z-20">
        <button
          onClick={() => onNavigate(Screen.PET_DETAILED_DASH)}
          className="flex size-10 w-10 h-10 items-center justify-center rounded-full bg-white dark:bg-[#23262d] shadow-sm hover:bg-slate-50 transition-colors"
        >
          <Icon name="arrow_back_ios_new" size={20} className="text-slate-900 dark:text-white" />
        </button>
        <div className="flex flex-col items-center">
          <h2 className="text-slate-900 dark:text-white text-lg font-bold leading-tight">Health Trends</h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">{selectedPet?.name || 'No pet selected'}</span>
        </div>
        <div className="w-10 h-10" />
      </header>

      <main className="flex-1 flex flex-col gap-4 px-4 overflow-y-auto no-scrollbar">
        <div className="bg-white/70 dark:bg-[#23262d]/70 p-1 rounded-xl flex gap-2">
          <button
            onClick={() => setTimeRange('7d')}
            className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${timeRange === '7d' ? 'bg-white dark:bg-[#1F2937] text-[#0ABAB5] shadow-sm' : 'text-slate-500 dark:text-slate-400'}`}
          >
            Last 7 Days
          </button>
          <button
            onClick={() => setTimeRange('30d')}
            className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${timeRange === '30d' ? 'bg-white dark:bg-[#1F2937] text-[#0ABAB5] shadow-sm' : 'text-slate-500 dark:text-slate-400'}`}
          >
            Last 30 Days
          </button>
        </div>

        {filteredReadings.length === 0 ? (
          <section className="bg-white dark:bg-[#23262d] rounded-3xl p-5 shadow-sm border border-teal-100 dark:border-teal-900/30">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0ABAB5]/10 text-[#0ABAB5] flex items-center justify-center shrink-0">
                <Icon name="analytics" size={20} />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white">No trend data yet</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">This screen stays empty for new users until real scan results are saved.</p>
              </div>
            </div>
            <ol className="mt-4 space-y-2 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-2"><span className="font-bold text-[#0ABAB5]">1.</span> Start a biomarker scan from the center button.</li>
              <li className="flex items-start gap-2"><span className="font-bold text-[#0ABAB5]">2.</span> Save the scan result.</li>
              <li className="flex items-start gap-2"><span className="font-bold text-[#0ABAB5]">3.</span> Come back here for trend analytics.</li>
            </ol>
            <button
              onClick={() => onNavigate(Screen.BIOMARKER_SCAN)}
              className="mt-4 w-full py-3 rounded-xl bg-[#0ABAB5] text-white font-bold"
            >
              Start First Scan
            </button>
          </section>
        ) : (
          <>
            <section className="bg-white dark:bg-[#23262d] rounded-3xl p-5 shadow-sm">
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Average</p>
                  <p className="text-xl font-extrabold mt-1">{avgGlucose}</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Latest</p>
                  <p className="text-xl font-extrabold mt-1">{latest?.value}</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Delta</p>
                  <p className="text-xl font-extrabold mt-1">{delta === null ? '--' : `${delta > 0 ? '+' : ''}${delta}`}</p>
                </div>
              </div>
            </section>

            <section className="bg-white dark:bg-[#23262d] rounded-3xl p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Recent Readings</h3>
              <div className="space-y-2">
                {filteredReadings.slice(0, 10).map((reading) => (
                  <div key={reading.id} className="flex items-center justify-between bg-slate-50 dark:bg-slate-800 rounded-xl px-3 py-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {new Date(reading.capturedAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                    <div className="text-right">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{reading.value} mg/dL</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{reading.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
};
