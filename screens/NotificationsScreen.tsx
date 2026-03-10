import React, { useMemo } from 'react';
import { Screen, Pet } from '../types';
import { Icon } from '../components/Icon';
import { getGlucoseReadings, getReminders } from '../lib/userLocalData';

interface Props {
  onNavigate: (screen: Screen) => void;
  userId?: string;
  selectedPet?: Pet;
}

export const NotificationsScreen: React.FC<Props> = ({ onNavigate, userId, selectedPet }) => {
  const reminders = useMemo(() => getReminders(userId), [userId]);
  const readings = useMemo(() => getGlucoseReadings(userId, selectedPet?.id), [userId, selectedPet?.id]);

  const latestReading = readings[0];
  const dynamicAlerts = useMemo(() => {
    if (!latestReading) {
      return [];
    }

    if (latestReading.status === 'Normal') {
      return [
        {
          id: `stable-${latestReading.id}`,
          title: 'Latest reading is stable',
          message: `${latestReading.value} mg/dL at ${new Date(latestReading.capturedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          color: 'teal',
          action: Screen.HEALTH_TRENDS
        }
      ];
    }

    const label = latestReading.status === 'High' ? 'Glucose elevated' : 'Glucose low';

    return [
      {
        id: `alert-${latestReading.id}`,
        title: label,
        message: `${latestReading.value} mg/dL at ${new Date(latestReading.capturedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Please review Health Trends.`,
        color: latestReading.status === 'High' ? 'orange' : 'red',
        action: Screen.HEALTH_TRENDS
      }
    ];
  }, [latestReading]);

  const hasContent = dynamicAlerts.length > 0 || reminders.length > 0;

  return (
    <div className="h-full w-full bg-[#f5f8f8] dark:bg-[#102222] flex flex-col relative text-gray-800 dark:text-gray-100 font-sans">
      <header className="px-6 py-4 flex items-center justify-between bg-[#f5f8f8]/95 dark:bg-[#102222]/95 backdrop-blur-md sticky top-0 z-30">
        <button
          onClick={() => onNavigate(Screen.PET_DETAILED_DASH)}
          className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors"
        >
          <Icon name="arrow_back" size={24} className="text-gray-900 dark:text-white" />
        </button>
        <h1 className="text-lg font-bold text-gray-900 dark:text-white">Notifications</h1>
        <div className="w-8" />
      </header>

      <main className="flex-1 overflow-y-auto px-6 pb-6 pt-2 no-scrollbar">
        {!hasContent && (
          <section className="bg-white dark:bg-[#1F2937] rounded-2xl p-5 border border-teal-100 dark:border-teal-900/30 mb-5">
            <div className="flex items-start gap-3">
              <div className="bg-[#0ABAB5]/10 p-2 rounded-full text-[#0ABAB5] flex-shrink-0">
                <Icon name="notifications_active" size={20} />
              </div>
              <div>
                <h3 className="font-bold text-sm text-gray-900 dark:text-white">No notifications yet</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">New users start empty. Alerts appear after scans or reminders are created.</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                onClick={() => onNavigate(Screen.BIOMARKER_SCAN)}
                className="py-2 rounded-xl bg-[#0ABAB5] text-white text-sm font-bold"
              >
                Run Scan
              </button>
              <button
                onClick={() => onNavigate(Screen.JOURNAL_HISTORY)}
                className="py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-bold"
              >
                Set Reminder
              </button>
            </div>
          </section>
        )}

        {dynamicAlerts.length > 0 && (
          <section className="mb-6">
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-3">Health Alerts</h2>
            {dynamicAlerts.map((alert) => (
              <div
                key={alert.id}
                className="bg-white dark:bg-[#1F2937] rounded-2xl p-4 shadow-sm border-l-4 border-[#0ABAB5] mb-3"
              >
                <div className="flex items-start gap-3">
                  <div className="bg-teal-50 dark:bg-teal-900/20 p-2 rounded-full text-teal-500 flex-shrink-0">
                    <Icon name="monitor_heart" size={20} />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-bold text-sm text-gray-900 dark:text-white">{alert.title}</h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">{alert.message}</p>
                    <button
                      onClick={() => onNavigate(alert.action)}
                      className="mt-3 text-[10px] font-bold bg-teal-50 dark:bg-teal-900/20 text-teal-600 px-3 py-1.5 rounded-full"
                    >
                      View Health Trends
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </section>
        )}

        <section>
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-3">Reminders</h2>
          {reminders.length === 0 ? (
            <div className="bg-white dark:bg-[#1F2937] rounded-2xl p-4 shadow-sm border border-gray-100 dark:border-gray-700 text-sm text-gray-500 dark:text-gray-400">
              No reminders set yet.
            </div>
          ) : (
            reminders.map((reminder) => (
              <div key={reminder.id} className="bg-white dark:bg-[#1F2937] rounded-2xl p-4 shadow-sm border-l-4 border-[#0ABAB5] mb-3">
                <div className="flex items-start gap-3">
                  <div className="bg-[#0ABAB5]/10 dark:bg-[#0ABAB5]/20 p-2 rounded-full text-[#0ABAB5] flex-shrink-0">
                    <Icon name="alarm" size={20} />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-bold text-sm text-gray-900 dark:text-white">{reminder.title}</h3>
                    <p className="text-xs text-gray-400 mt-1 leading-relaxed">{reminder.message}</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  );
};
