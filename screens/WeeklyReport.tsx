import React, { useMemo } from 'react';
import { Screen, Pet } from '../types';
import { Icon } from '../components/Icon';
import { getGlucoseReadings, getJournalEntries } from '../lib/userLocalData';

interface Props {
  onNavigate: (screen: Screen) => void;
  selectedPet?: Pet;
  userId?: string;
}

function isWithinDays(isoDate: string, days: number): boolean {
  return Date.now() - new Date(isoDate).getTime() <= days * 24 * 60 * 60 * 1000;
}

function getWeeklyStatus(avgGlucose: number | null): { label: string; color: string } {
  if (avgGlucose === null) {
    return { label: 'Waiting for data', color: 'text-gray-500' };
  }
  if (avgGlucose < 70) {
    return { label: 'Glucose too low', color: 'text-red-500' };
  }
  if (avgGlucose > 120) {
    return { label: 'Glucose elevated', color: 'text-orange-500' };
  }
  return { label: 'Stable range', color: 'text-emerald-500' };
}

export const WeeklyReport: React.FC<Props> = ({ onNavigate, selectedPet, userId }) => {
  const petId = selectedPet?.id;

  const scans = useMemo(
    () => getGlucoseReadings(userId, petId).filter((item) => isWithinDays(item.capturedAt, 7)),
    [userId, petId]
  );

  const entries = useMemo(
    () => getJournalEntries(userId, petId).filter((item) => isWithinDays(item.createdAt, 7)),
    [userId, petId]
  );

  const avgGlucose = scans.length
    ? Math.round(scans.reduce((sum, item) => sum + item.value, 0) / scans.length)
    : null;
  const status = getWeeklyStatus(avgGlucose);
  const hasData = scans.length > 0 || entries.length > 0;

  return (
    <div className="h-full w-full bg-[#f5f8f8] dark:bg-[#102222] text-[#101819] dark:text-gray-100 font-sans flex flex-col relative overflow-hidden">
      <div className="z-50 bg-[#f5f8f8]/95 dark:bg-[#102222]/95 backdrop-blur-md border-b border-gray-200/50 dark:border-gray-800/50 px-4 py-3 flex items-center justify-between shrink-0">
        <button
          onClick={() => onNavigate(Screen.PET_DETAILED_DASH)}
          className="flex items-center justify-center w-10 h-10 rounded-full hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors text-[#101819] dark:text-white"
        >
          <Icon name="arrow_back" size={24} />
        </button>
        <h1 className="text-lg font-bold text-[#101819] dark:text-white tracking-tight">Weekly Health Report</h1>
        <div className="w-10 h-10" />
      </div>

      <main className="flex-1 overflow-y-auto no-scrollbar pb-10">
        <div className="max-w-md mx-auto w-full px-5 pt-6 flex flex-col gap-5">
          <section className="bg-white dark:bg-[#1f2229] rounded-2xl p-5 shadow-sm border border-gray-100 dark:border-gray-800">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Pet</h2>
            <p className="text-lg font-extrabold mt-1">{selectedPet?.name || 'No pet selected'}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Last 7 days summary based on real entries only.</p>
          </section>

          {!hasData && (
            <section className="bg-white dark:bg-[#1f2229] rounded-2xl p-5 shadow-sm border border-teal-100 dark:border-teal-900/30">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0ABAB5]/10 text-[#0ABAB5] flex items-center justify-center shrink-0">
                  <Icon name="tips_and_updates" size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 dark:text-white">No weekly report yet</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Your first report is generated after your first scan or journal log.</p>
                </div>
              </div>
              <ol className="mt-4 space-y-2 text-sm text-gray-700 dark:text-gray-300">
                <li className="flex items-start gap-2"><span className="font-bold text-[#0ABAB5]">1.</span> Run a biomarker scan.</li>
                <li className="flex items-start gap-2"><span className="font-bold text-[#0ABAB5]">2.</span> Save scan result to journal.</li>
                <li className="flex items-start gap-2"><span className="font-bold text-[#0ABAB5]">3.</span> Return here for trend summary.</li>
              </ol>
              <button
                onClick={() => onNavigate(Screen.BIOMARKER_SCAN)}
                className="mt-4 w-full py-3 rounded-xl bg-[#0ABAB5] text-white font-bold"
              >
                Start First Scan
              </button>
            </section>
          )}

          <section className="bg-white dark:bg-[#1f2229] rounded-2xl p-5 shadow-sm border border-gray-100 dark:border-gray-800">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#101819] dark:text-white">Weekly Snapshot</h3>
              <span className={`text-xs font-bold ${status.color}`}>{status.label}</span>
            </div>
            <div className="grid grid-cols-3 gap-3 mt-4">
              <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-3">
                <p className="text-[10px] uppercase font-bold text-gray-400">Scans</p>
                <p className="text-xl font-extrabold mt-1">{scans.length}</p>
              </div>
              <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-3">
                <p className="text-[10px] uppercase font-bold text-gray-400">Avg Glucose</p>
                <p className="text-xl font-extrabold mt-1">{avgGlucose ?? '--'}</p>
              </div>
              <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-3">
                <p className="text-[10px] uppercase font-bold text-gray-400">Journal Logs</p>
                <p className="text-xl font-extrabold mt-1">{entries.length}</p>
              </div>
            </div>
          </section>

          {scans.length > 0 && (
            <section className="bg-white dark:bg-[#1f2229] rounded-2xl p-5 shadow-sm border border-gray-100 dark:border-gray-800">
              <h3 className="text-sm font-bold text-[#101819] dark:text-white mb-3">Recent Scan Values</h3>
              <div className="space-y-2">
                {scans.slice(0, 5).map((scan) => (
                  <div key={scan.id} className="flex items-center justify-between bg-gray-50 dark:bg-gray-800 rounded-xl px-3 py-2">
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {new Date(scan.capturedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span className="text-sm font-bold text-gray-900 dark:text-white">{scan.value} mg/dL</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
};
