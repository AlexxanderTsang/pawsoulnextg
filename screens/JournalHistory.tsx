import React, { useMemo, useState } from 'react';
import { Screen, Pet } from '../types';
import { Icon } from '../components/Icon';
import { addReminder, getJournalEntries } from '../lib/userLocalData';

interface Props {
  onNavigate: (screen: Screen) => void;
  userId?: string;
  selectedPet?: Pet;
}

const FILTERS = ['All', 'Food', 'Exercise', 'Meds', 'Symptom', 'Health'];

export const JournalHistory: React.FC<Props> = ({ onNavigate, userId, selectedPet }) => {
  const [activeFilter, setActiveFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAlertOpen, setIsAlertOpen] = useState(false);
  const [alertTime, setAlertTime] = useState('09:00');
  const [alertType, setAlertType] = useState('Medication');

  const entries = useMemo(
    () => getJournalEntries(userId, selectedPet?.id),
    [userId, selectedPet?.id]
  );

  const filteredEntries = useMemo(() => {
    return entries.filter((entry) => {
      const matchesFilter = activeFilter === 'All' || entry.category === activeFilter;
      const matchesSearch =
        entry.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        entry.note.toLowerCase().includes(searchQuery.toLowerCase());

      return matchesFilter && matchesSearch;
    });
  }, [entries, activeFilter, searchQuery]);

  const handleSetAlert = () => {
    addReminder(userId, {
      userId: userId || 'guest',
      type: alertType,
      time: alertTime,
      title: alertType,
      message: `Scheduled for ${alertTime}`
    });
    setIsAlertOpen(false);
  };

  return (
    <div className="font-sans bg-[#f5f8f8] dark:bg-[#102222] text-[#101819] dark:text-gray-100 antialiased h-full flex flex-col relative">
      <div className="z-30 bg-[#f5f8f8]/95 dark:bg-[#102222]/95 backdrop-blur-md border-b border-gray-200/50 dark:border-gray-800/50 px-4 py-3 flex items-center justify-between shrink-0 relative">
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate(Screen.PET_DETAILED_DASH)}
            className="flex items-center justify-center w-10 h-10 rounded-full hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors text-[#101819] dark:text-white"
          >
            <Icon name="arrow_back" size={24} />
          </button>
          <div>
            <h1 className="text-xl font-extrabold text-[#101819] dark:text-white tracking-tight">Journal History</h1>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">{selectedPet?.name || 'Selected pet'}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsAlertOpen(true)}
            className="w-10 h-10 rounded-full bg-[#0ABAB5] text-white flex items-center justify-center font-bold text-xs border-2 border-white dark:border-[#102222] shadow-sm hover:bg-[#089c97] transition-colors"
          >
            <Icon name="add_alarm" size={20} />
          </button>
          <button
            onClick={() => onNavigate(Screen.JOURNAL_ENTRY)}
            className="h-10 px-3 rounded-full bg-white dark:bg-[#1F2937] text-[#0ABAB5] font-bold text-xs border border-[#0ABAB5]/20"
          >
            New Entry
          </button>
        </div>
      </div>

      {isAlertOpen && (
        <div className="absolute inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm px-4">
          <div className="bg-white dark:bg-[#1F2937] w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-extrabold text-gray-900 dark:text-white">Set Reminder</h2>
              <button onClick={() => setIsAlertOpen(false)} className="p-1 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-400">
                <Icon name="close" size={24} />
              </button>
            </div>

            <div className="space-y-6">
              <div>
                <label className="text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-2 block">Time</label>
                <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-4 flex justify-center">
                  <input
                    type="time"
                    value={alertTime}
                    onChange={(event) => setAlertTime(event.target.value)}
                    className="bg-transparent border-none text-3xl font-bold text-gray-900 dark:text-white text-center focus:ring-0 w-full"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-3 block">Event Type</label>
                <div className="grid grid-cols-2 gap-3">
                  {['Medication', 'Food', 'Walk', 'Grooming'].map((type) => (
                    <button
                      key={type}
                      onClick={() => setAlertType(type)}
                      className={`py-3.5 px-4 rounded-xl text-sm font-bold transition-all shadow-sm ${
                        alertType === type
                          ? 'bg-white dark:bg-[#1F2937] border-2 border-[#0ABAB5] text-[#0ABAB5] shadow-[#0ABAB5]/10'
                          : 'bg-white dark:bg-[#1F2937] border border-gray-100 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-50'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={handleSetAlert}
                className="w-full h-12 bg-[#0ABAB5] text-white rounded-xl text-sm font-bold shadow-lg shadow-[#0ABAB5]/20"
              >
                Save Reminder
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 overflow-y-auto px-5 pb-6 pt-4 no-scrollbar">
        <div className="mb-4 flex gap-2">
          <div className="flex-1 relative">
            <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="w-full bg-white dark:bg-[#1f2229] border-none rounded-xl py-3 pl-11 pr-4 text-sm font-medium shadow-sm focus:ring-2 focus:ring-[#0ABAB5]/50 placeholder:text-gray-400 dark:placeholder:text-gray-600 outline-none"
              placeholder="Search notes, symptoms..."
              type="text"
            />
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3 mb-3">
          {FILTERS.map((filter) => (
            <button
              key={filter}
              onClick={() => setActiveFilter(filter)}
              className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                activeFilter === filter
                  ? 'bg-[#0ABAB5] text-white shadow-sm'
                  : 'bg-white dark:bg-[#1f2229] text-gray-600 dark:text-gray-300 border border-gray-100 dark:border-gray-700'
              }`}
            >
              {filter}
            </button>
          ))}
        </div>

        {filteredEntries.length === 0 ? (
          <section className="bg-white dark:bg-[#1f2229] rounded-2xl p-5 border border-teal-100 dark:border-teal-900/30">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0ABAB5]/10 text-[#0ABAB5] flex items-center justify-center shrink-0">
                <Icon name="menu_book" size={20} />
              </div>
              <div>
                <h2 className="font-bold text-gray-900 dark:text-white">No journal history yet</h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  We start with a clean timeline. Add your first note to build personalized insights.
                </p>
              </div>
            </div>
            <ol className="mt-4 space-y-2 text-sm text-gray-700 dark:text-gray-300">
              <li className="flex items-start gap-2"><span className="font-bold text-[#0ABAB5]">1.</span> Tap <strong>New Entry</strong>.</li>
              <li className="flex items-start gap-2"><span className="font-bold text-[#0ABAB5]">2.</span> Pick mood + category and save.</li>
              <li className="flex items-start gap-2"><span className="font-bold text-[#0ABAB5]">3.</span> Use reminders to stay consistent.</li>
            </ol>
            <button
              onClick={() => onNavigate(Screen.JOURNAL_ENTRY)}
              className="mt-4 w-full py-3 rounded-xl bg-[#0ABAB5] text-white font-bold"
            >
              Add First Entry
            </button>
          </section>
        ) : (
          <div className="space-y-3">
            {filteredEntries.map((entry) => (
              <article key={entry.id} className="bg-white dark:bg-[#1f2229] rounded-2xl p-4 shadow-sm border border-gray-100 dark:border-gray-800">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">{entry.title}</h3>
                  <span className="text-[10px] text-gray-400">
                    {new Date(entry.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-[#0ABAB5]/10 text-[#0ABAB5]">{entry.category}</span>
                  {entry.mood && (
                    <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-300">{entry.mood}</span>
                  )}
                </div>
                <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">{entry.note}</p>
                {entry.images && entry.images.length > 0 && (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {entry.images.map((image, index) => (
                      <img
                        key={`${entry.id}-image-${index}`}
                        src={image}
                        alt={`Journal attachment ${index + 1}`}
                        className="h-20 w-full object-cover rounded-lg border border-gray-200 dark:border-gray-700"
                      />
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};
