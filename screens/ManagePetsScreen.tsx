import React from 'react';
import { Screen, Pet } from '../types';
import { Icon } from '../components/Icon';

interface Props {
  onNavigate: (screen: Screen) => void;
  pets: Pet[];
  onSelectPet: (id: string) => void;
  onEditPet: (id: string) => void;
  onAddPet: () => void;
  userEmail?: string;
}

export const ManagePetsScreen: React.FC<Props> = ({ onNavigate, pets, onSelectPet, onEditPet, onAddPet, userEmail }) => {
  return (
    <div className="h-full w-full bg-[#F5F8F8] dark:bg-[#102222] flex flex-col relative text-gray-900 dark:text-gray-100 font-sans">
      {/* Status Bar */}
      <div className="h-12 px-6 flex justify-between items-center z-20 bg-[#F5F8F8] dark:bg-[#102222] flex-shrink-0">
        <span className="font-bold text-sm tracking-wide text-gray-800 dark:text-gray-200">9:41</span>
        <div className="flex gap-2 text-sm text-gray-800 dark:text-gray-200">
          <Icon name="signal_cellular_alt" size={18} />
          <Icon name="wifi" size={18} />
          <Icon name="battery_full" size={18} />
        </div>
      </div>

      <header className="flex items-center justify-between p-5 sticky top-0 z-30 bg-[#F5F8F8]/90 dark:bg-[#102222]/90 backdrop-blur-md">
        <button 
            onClick={() => onNavigate(Screen.PET_DETAILED_DASH)}
            className="flex items-center justify-center w-10 h-10 rounded-full hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors text-gray-800 dark:text-gray-200"
        >
          <Icon name="arrow_back_ios_new" />
        </button>
        <h2 className="text-lg font-bold tracking-tight text-gray-900 dark:text-white">Manage Pets</h2>
        <div className="w-10 h-10"></div> 
      </header>

      <main className="flex-1 flex flex-col w-full px-5 pt-2 pb-10 gap-4 overflow-y-auto no-scrollbar">
        <div className="mb-2 px-1">
          <p className="text-gray-500 dark:text-gray-400 text-sm">Select a pet to view their journal or edit their profile details.</p>
        </div>

        {pets.map((pet) => {
          // Determine styles based on status
          let containerClass = "bg-white dark:bg-[#1F2937] border-gray-200 dark:border-gray-700";
          let iconContainerClass = "bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400";
          let badgeClass = "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600";
          let badgeDotClass = "bg-gray-500";
          let iconName = pet.type === 'Dog' ? 'pets' : 'cruelty_free';
          
          if (pet.status === 'Healthy') {
             // Default white card, specific badge
             badgeClass = "bg-primary/10 text-primary border-primary/20";
             badgeDotClass = "bg-primary";
          } else if (pet.status === 'Scan Due') {
             iconContainerClass = "bg-orange-100 dark:bg-orange-900/30 text-orange-500";
             badgeClass = "bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 border-orange-200 dark:border-orange-800";
             badgeDotClass = "bg-orange-500 animate-pulse";
          } else if (pet.status === 'Vax Due') {
             iconContainerClass = "bg-blue-100 dark:bg-blue-900/30 text-blue-500";
             badgeClass = "bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800";
             badgeDotClass = "bg-blue-500"; 
          }

          return (
            <div 
                key={pet.id}
                onClick={() => onSelectPet(pet.id)}
                className={`${containerClass} rounded-2xl p-4 shadow-sm border flex items-center gap-4 relative overflow-hidden group hover:shadow-md transition-all duration-300 cursor-pointer`}
            >
              {pet.image ? (
                <div 
                    className="w-16 h-16 rounded-full bg-cover bg-center shrink-0 border-2 border-gray-100 dark:border-gray-600 shadow-sm" 
                    style={{ backgroundImage: `url('${pet.image}')` }}
                ></div>
              ) : (
                <div className={`w-16 h-16 rounded-full shrink-0 border-2 border-gray-100 dark:border-gray-600 shadow-sm flex items-center justify-center ${iconContainerClass}`}>
                    <Icon name={iconName} className="text-3xl" filled />
                </div>
              )}
              
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-bold text-lg text-gray-900 dark:text-white truncate leading-none">{pet.name}</h3>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeClass}`}>
                    {pet.status === 'Vax Due' ? (
                       <Icon name="vaccines" size={10} className="mr-0.5" />
                    ) : (
                       <span className={`w-1.5 h-1.5 rounded-full ${badgeDotClass}`}></span>
                    )}
                    {pet.status}
                  </span>
                </div>
                <p className="text-sm text-gray-500 dark:text-gray-400 truncate font-medium">{pet.breed}</p>
              </div>
              <button 
                onClick={(e) => { e.stopPropagation(); onEditPet(pet.id); }}
                className="flex items-center justify-center w-10 h-10 rounded-full text-gray-400 hover:text-primary hover:bg-primary/5 dark:hover:bg-primary/20 transition-colors border border-transparent hover:border-primary/10"
              >
                <Icon name="edit" size={20} />
              </button>
            </div>
          );
        })}

        {pets.length === 0 && (
          <div className="bg-white dark:bg-[#1F2937] rounded-2xl p-5 text-center border border-gray-200 dark:border-gray-700">
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">No pet profile yet.</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Tap “Add New Pet” to create one.</p>
          </div>
        )}

        {/* Add New Pet */}
        <button 
            onClick={onAddPet}
            className="mt-4 w-full flex flex-col items-center justify-center gap-3 p-6 rounded-2xl border-2 border-dashed border-gray-300 dark:border-gray-600 text-gray-400 dark:text-gray-500 hover:border-primary hover:text-primary hover:bg-primary/5 transition-all duration-300 group cursor-pointer bg-transparent"
        >
          <div className="w-14 h-14 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-colors duration-300 shadow-sm">
            <Icon name="add" className="text-3xl" />
          </div>
          <div className="text-center">
            <span className="block font-bold text-gray-900 dark:text-white group-hover:text-primary transition-colors">Add New Pet</span>
            <span className="block text-xs text-gray-500 dark:text-gray-400 mt-1">Create a profile to start tracking</span>
          </div>
        </button>

        <div className="mt-auto pt-8 text-center pb-4">
          <p className="text-[10px] text-gray-400 uppercase tracking-widest font-bold">Account: {userEmail || 'Signed-in user'}</p>
        </div>
      </main>
    </div>
  );
};
