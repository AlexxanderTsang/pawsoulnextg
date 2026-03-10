import React, { useEffect, useRef, useState } from 'react';
import { Screen, Pet } from '../types';
import { Icon } from '../components/Icon';
import { addJournalEntry } from '../lib/userLocalData';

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

export const JournalEntry: React.FC<Props> = ({ onNavigate, selectedPetId, pets, userId }) => {
  const [timeOfDay, setTimeOfDay] = useState<'Morning' | 'Afternoon' | 'Evening'>('Morning');
  
  // Form State
  const [note, setNote] = useState('');
  const [mood, setMood] = useState('As usual');
  const [category, setCategory] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const pet = pets.find(p => p.id === selectedPetId) || pets[0] || FALLBACK_PET;

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) {
      setTimeOfDay('Morning');
    } else if (hour >= 12 && hour < 17) {
      setTimeOfDay('Afternoon');
    } else {
      setTimeOfDay('Evening');
    }
  }, []);

  const getQuickActions = () => {
    switch (timeOfDay) {
      case 'Morning':
        return [
          { 
            icon: 'bakery_dining', 
            label: 'Breakfast', 
            color: 'text-yellow-500',
            template: {
                note: `Ate breakfast. Appetite was good.`,
                mood: 'Excited',
                category: 'Food'
            }
          },
          { 
            icon: 'water_drop', 
            label: 'Potty', 
            color: 'text-blue-400',
            template: {
                note: `Went potty outside. Normal stool.`,
                mood: 'As usual',
                category: 'Exercise' 
            }
          },
          { 
            icon: 'pets', 
            label: 'Morning Walk', 
            color: 'text-green-500',
            template: {
                note: `Went for a morning walk. Energy levels were normal.`,
                mood: 'As usual',
                category: 'Exercise'
            }
          }
        ];
      case 'Afternoon':
        return [
          { 
            icon: 'sports_baseball', 
            label: 'Play Time', 
            color: 'text-orange-500',
            template: {
                note: `Played fetch in the yard for 20 mins. ${pet.name} had lots of fun!`,
                mood: 'Excited',
                category: 'Exercise'
            }
          },
          { 
            icon: 'lunch_dining', 
            label: 'Snack/Treat', 
            color: 'text-amber-500',
            template: {
                note: `Given a midday treat/snack.`,
                mood: 'Excited',
                category: 'Food'
            }
          },
          { 
            icon: 'explore', 
            label: 'Adventure', 
            color: 'text-teal-500',
            template: {
                note: `Went on a little adventure to the park.`,
                mood: 'As usual',
                category: 'Exercise'
            }
          }
        ];
      case 'Evening':
        return [
          { 
            icon: 'dinner_dining', 
            label: 'Dinner', 
            color: 'text-rose-500',
            template: {
                note: `Ate all of dinner.`,
                mood: 'Excited',
                category: 'Food'
            }
          },
          { 
            icon: 'favorite', 
            label: 'Cuddles', 
            color: 'text-pink-400',
            template: {
                note: `Relaxing cuddle time on the sofa.`,
                mood: 'As usual',
                category: null
            }
          },
          { 
            icon: 'bedtime', 
            label: 'Sleep', 
            color: 'text-indigo-400',
            template: {
                note: `Went to sleep for the night.`,
                mood: 'Tired',
                category: null
            }
          }
        ];
      default:
        return [];
    }
  };

  const handleApplyTemplate = (template: { note: string, mood: string, category: string | null }) => {
    setNote(template.note);
    setMood(template.mood);
    setCategory(template.category);
  };

  const handleSaveEntry = () => {
    if (!userId) {
      onNavigate(Screen.JOURNAL_HISTORY);
      return;
    }

    const trimmedNote = note.trim();
    const resolvedCategory = category || 'Health';

    addJournalEntry(userId, {
      userId,
      petId: pet.id,
      title: trimmedNote ? trimmedNote.slice(0, 40) : `${resolvedCategory} Update`,
      category: resolvedCategory,
      mood,
      note: trimmedNote || `${resolvedCategory} update logged for ${pet.name}.`,
      images: photos.length > 0 ? photos : undefined
    });

    onNavigate(Screen.JOURNAL_HISTORY);
  };

  const actions = getQuickActions();

  const handleAddPhotoClick = () => {
    photoInputRef.current?.click();
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });

  const handlePhotoInputChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.target.files || []);
    if (selectedFiles.length === 0) {
      return;
    }

    const remainingSlots = Math.max(0, 3 - photos.length);
    const filesToRead = selectedFiles.slice(0, remainingSlots);

    const nextPhotos: string[] = [];
    for (const file of filesToRead) {
      if (!file.type.startsWith('image/')) {
        continue;
      }
      if (file.size > 6 * 1024 * 1024) {
        continue;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        nextPhotos.push(dataUrl);
      } catch {
        // Skip unreadable file and continue with others.
      }
    }

    if (nextPhotos.length > 0) {
      setPhotos((previous) => [...previous, ...nextPhotos].slice(0, 3));
    }

    event.target.value = '';
  };

  const handleRemovePhoto = (indexToRemove: number) => {
    setPhotos((previous) => previous.filter((_, index) => index !== indexToRemove));
  };

  // Helper for Mood Button rendering
  const MoodButton = ({ label, icon, colorClass, selectedClass, borderColor }: any) => {
    const isSelected = mood === label;
    return (
        <div 
            onClick={() => setMood(label)}
            className="flex flex-col items-center group cursor-pointer w-1/5"
        >
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-2 shadow-sm transition-all duration-200 border-2 ${isSelected ? borderColor : 'border-transparent'} ${isSelected ? selectedClass : 'bg-white dark:bg-[#1E1E1E] group-hover:bg-gray-50 dark:group-hover:bg-gray-800'}`}>
                <Icon name={icon} className={`text-3xl transition-colors ${isSelected ? colorClass : 'text-gray-400 dark:text-gray-500'}`} />
            </div>
            <span className={`text-xs font-semibold text-center transition-colors ${isSelected ? colorClass : 'text-gray-500 dark:text-gray-400'}`}>{label}</span>
        </div>
    );
  };

  return (
    <div className="h-full w-full bg-[#f5f8f8] dark:bg-[#102222] flex flex-col relative text-[#1F2937] dark:text-[#F3F4F6] font-sans">
        {/* Status Bar */}
      <div className="h-12 px-6 flex justify-between items-center z-20 bg-[#f5f8f8] dark:bg-[#102222] flex-shrink-0">
        <span className="font-bold text-sm tracking-wide">9:41</span>
        <div className="flex gap-2 text-sm">
          <Icon name="signal_cellular_alt" size={18} />
          <Icon name="wifi" size={18} />
          <Icon name="battery_full" size={18} />
        </div>
      </div>

      <header className="px-5 py-3 flex justify-between items-center shrink-0 bg-[#f5f8f8]/95 dark:bg-[#102222]/95 backdrop-blur-sm z-10 border-b border-transparent dark:border-[#374151]">
        <button 
            onClick={() => onNavigate(Screen.JOURNAL_HISTORY)}
            className="text-gray-500 dark:text-gray-400 text-base font-semibold hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
        >
            Cancel
        </button>
        <h1 className="text-lg font-extrabold text-[#1F2937] dark:text-[#F3F4F6] tracking-tight">New Entry</h1>
        <button 
            onClick={handleSaveEntry}
            className="text-[#0ABAB5] font-bold text-base hover:text-[#008f84] transition-colors"
        >
            Save
        </button>
      </header>

      <main className="flex-1 overflow-y-auto overflow-x-hidden pb-28 no-scrollbar">
        {/* Quick Log Templates */}
        <div className="px-5 mt-4 mb-6">
            <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Quick Log</h2>
                <span className="text-xs text-[#0ABAB5] font-semibold bg-[#0ABAB5]/10 px-2 py-1 rounded-full">New User Friendly</span>
            </div>
            <div className="flex space-x-3 overflow-x-auto no-scrollbar pb-1">
                {actions.map((action, idx) => (
                    <button 
                        key={idx} 
                        onClick={() => handleApplyTemplate(action.template)}
                        className="flex-shrink-0 flex items-center space-x-2 bg-white dark:bg-[#1E1E1E] border border-gray-200 dark:border-[#374151] px-4 py-2.5 rounded-xl shadow-sm active:scale-95 transition-transform hover:bg-gray-50 dark:hover:bg-[#252525]"
                    >
                        <Icon name={action.icon} className={`${action.color} text-xl`} />
                        <span className="font-semibold text-[#1F2937] dark:text-[#F3F4F6] text-sm">{action.label}</span>
                    </button>
                ))}
            </div>
        </div>

        {/* Mood Selector */}
        <div className="px-5 mb-6">
            <h2 className="text-xl font-bold text-[#1F2937] dark:text-[#F3F4F6] mb-4">How is {pet.name} doing?</h2>
            <div className="flex justify-between items-start space-x-2">
                <MoodButton 
                    label="Unwell" 
                    icon="thunderstorm" 
                    colorClass="text-blue-500" 
                    selectedClass="bg-blue-50 dark:bg-blue-900/20"
                    borderColor="border-blue-200 dark:border-blue-800"
                />
                <MoodButton 
                    label="Anxious" 
                    icon="blur_on" 
                    colorClass="text-indigo-500" 
                    selectedClass="bg-indigo-50 dark:bg-indigo-900/20"
                    borderColor="border-indigo-200 dark:border-indigo-800"
                />
                <MoodButton 
                    label="Tired" 
                    icon="bedtime" 
                    colorClass="text-purple-500" 
                    selectedClass="bg-purple-50 dark:bg-purple-900/20"
                    borderColor="border-purple-200 dark:border-purple-800"
                />
                <MoodButton 
                    label="As usual" 
                    icon="wb_sunny" 
                    colorClass="text-[#0ABAB5]" 
                    selectedClass="bg-[#0ABAB5]/10"
                    borderColor="border-[#0ABAB5]"
                />
                <MoodButton 
                    label="Excited" 
                    icon="auto_awesome" 
                    colorClass="text-yellow-500" 
                    selectedClass="bg-yellow-50 dark:bg-yellow-900/20"
                    borderColor="border-yellow-200 dark:border-yellow-800"
                />
            </div>
        </div>

        {/* Note Input */}
        <div className="px-5 mb-6">
            <div className="relative">
                <textarea 
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full h-32 p-4 rounded-2xl bg-white dark:bg-[#1E1E1E] border-2 border-gray-100 dark:border-[#374151] focus:border-[#0ABAB5] focus:ring-0 text-[#1F2937] dark:text-[#F3F4F6] placeholder-gray-400 text-base resize-none shadow-sm transition-all" 
                    placeholder="Add notes here... AI will suggest tags based on your input."
                ></textarea>
                <div className="absolute bottom-3 right-3 flex space-x-2">
                    <button className="p-1.5 rounded-full bg-gray-50 dark:bg-gray-800 text-gray-400 dark:text-gray-400 hover:text-[#0ABAB5] transition-colors">
                        <Icon name="mic" size={20} />
                    </button>
                    <button
                        onClick={handleAddPhotoClick}
                        className="p-1.5 rounded-full bg-gray-50 dark:bg-gray-800 text-gray-400 dark:text-gray-400 hover:text-[#0ABAB5] transition-colors"
                    >
                        <Icon name="add_a_photo" size={20} />
                    </button>
                </div>
            </div>
            <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                className="hidden"
                onChange={(event) => {
                  void handlePhotoInputChange(event);
                }}
            />
            {photos.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {photos.map((photo, index) => (
                  <div key={`${photo}-${index}`} className="relative rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700">
                    <img src={photo} alt={`Entry photo ${index + 1}`} className="w-full h-20 object-cover" />
                    <button
                      onClick={() => handleRemovePhoto(index)}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center"
                      aria-label={`Remove photo ${index + 1}`}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-2 text-[11px] text-gray-400">Photo upload: up to 3 images, 6MB each.</p>
        </div>

        {/* Categories */}
        <div className="px-5 mb-24">
            <h2 className="text-xl font-bold text-[#1F2937] dark:text-[#F3F4F6] mb-4">What's this entry about?</h2>
            <div className="grid grid-cols-2 gap-3">
                <button 
                    onClick={() => setCategory('Food')}
                    className={`relative overflow-hidden group rounded-2xl h-20 flex items-center px-4 hover:shadow-md transition-all active:scale-95 ${category === 'Food' ? 'bg-orange-100 ring-2 ring-orange-300' : 'bg-[#FFF8E7] dark:bg-orange-900/20'}`}
                >
                    <div className="w-10 h-10 rounded-full bg-[#FFE0B2] dark:bg-orange-800 text-[#F57C00] flex items-center justify-center mr-3 shadow-sm shrink-0">
                        <Icon name="restaurant" className="text-lg" />
                    </div>
                    <span className="text-base font-bold text-gray-800 dark:text-orange-100">Food</span>
                </button>
                
                <button 
                    onClick={() => setCategory('Exercise')}
                    className={`relative overflow-hidden group rounded-2xl h-20 flex items-center px-4 hover:shadow-md transition-all active:scale-95 ${category === 'Exercise' ? 'bg-teal-100 ring-2 ring-teal-300' : 'bg-[#E0F7FA] dark:bg-teal-900/20'}`}
                >
                    <div className="w-10 h-10 rounded-full bg-[#B2EBF2] dark:bg-teal-800 text-[#00ACC1] flex items-center justify-center mr-3 shadow-sm shrink-0">
                        <Icon name="directions_run" className="text-lg" />
                    </div>
                    <span className="text-base font-bold text-gray-800 dark:text-teal-100">Exercise</span>
                </button>

                 <button 
                    onClick={() => setCategory('Meds')}
                    className={`relative overflow-hidden group rounded-2xl h-20 flex items-center px-4 hover:shadow-md transition-all active:scale-95 ${category === 'Meds' ? 'bg-purple-100 ring-2 ring-purple-300' : 'bg-[#F3E5F5] dark:bg-purple-900/20'}`}
                >
                    <div className="w-10 h-10 rounded-full bg-[#E1BEE7] dark:bg-purple-800 text-[#8E24AA] flex items-center justify-center mr-3 shadow-sm shrink-0">
                        <Icon name="medication" className="text-lg" />
                    </div>
                    <span className="text-base font-bold text-gray-800 dark:text-purple-100">Meds</span>
                </button>

                 <button 
                    onClick={() => setCategory('Symptom')}
                    className={`relative overflow-hidden group rounded-2xl h-20 flex items-center px-4 hover:shadow-md transition-all active:scale-95 ${category === 'Symptom' ? 'bg-blue-100 ring-2 ring-blue-300' : 'bg-[#E3F2FD] dark:bg-blue-900/20'}`}
                >
                    <div className="w-10 h-10 rounded-full bg-[#BBDEFB] dark:bg-blue-800 text-[#1E88E5] flex items-center justify-center mr-3 shadow-sm shrink-0">
                        <Icon name="thermostat" className="text-lg" />
                    </div>
                    <span className="text-base font-bold text-gray-800 dark:text-blue-100">Symptom</span>
                </button>
            </div>
            {/* Suggested tags section removed */}
        </div>

      </main>

      <div className="absolute bottom-0 w-full p-5 bg-gradient-to-t from-[#f5f8f8] via-[#f5f8f8] to-transparent dark:from-[#102222] dark:via-[#102222] pointer-events-none pb-8 z-30 flex flex-col items-center">
            <button 
                onClick={handleSaveEntry}
                className="w-full bg-[#0ABAB5] hover:bg-[#008f84] text-white font-bold text-lg py-4 rounded-3xl shadow-[0_10px_30px_-10px_rgba(0,0,0,0.2)] pointer-events-auto active:scale-[0.98] transition-all flex items-center justify-center space-x-2 group"
            >
                <span>Save Entry</span>
                <Icon name="check" className="group-hover:translate-x-1 transition-transform" />
            </button>
      </div>
    </div>
  );
};
