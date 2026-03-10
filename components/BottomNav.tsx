import React from 'react';
import { Icon } from './Icon';
import { Screen } from '../types';

interface BottomNavProps {
  currentScreen: Screen;
  onNavigate: (screen: Screen) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ currentScreen, onNavigate }) => {
  const getIconColor = (screen: Screen) => {
    // If we are on detailed dash, that's effectively "Home"
    const isActive = currentScreen === screen || (screen === Screen.PET_DETAILED_DASH && currentScreen === Screen.DASHBOARD);
    return isActive ? "text-primary" : "text-gray-400 dark:text-gray-500";
  };

  return (
    <div className="absolute bottom-0 w-full bg-white dark:bg-[#1F2937] border-t border-gray-100 dark:border-gray-800 pb-8 pt-2 px-6 rounded-t-[2.5rem] shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.05)] z-50">
      <div className="flex justify-between items-center relative h-16">
        <div className="flex gap-10 pl-4">
          <button 
            onClick={() => onNavigate(Screen.PET_DETAILED_DASH)} 
            className={`flex flex-col items-center gap-1 group ${getIconColor(Screen.PET_DETAILED_DASH)}`}
          >
            <Icon name="dashboard" size={26} className="transition-transform group-hover:scale-110" />
            {(currentScreen === Screen.PET_DETAILED_DASH || currentScreen === Screen.DASHBOARD) && (
               <span className="w-1 h-1 bg-primary rounded-full mt-0.5"></span>
            )}
          </button>
          <button 
            onClick={() => onNavigate(Screen.JOURNAL_HISTORY)}
            className={`flex flex-col items-center gap-1 group ${getIconColor(Screen.JOURNAL_HISTORY)}`}
          >
            <Icon name="menu_book" size={26} className="transition-transform group-hover:scale-110" />
            {currentScreen === Screen.JOURNAL_HISTORY && (
               <span className="w-1 h-1 bg-primary rounded-full mt-0.5"></span>
            )}
          </button>
        </div>

        <div className="absolute -top-10 left-1/2 transform -translate-x-1/2">
          <button 
            onClick={() => onNavigate(Screen.BIOMARKER_SCAN)}
            className="w-[4.5rem] h-[4.5rem] bg-gradient-to-tr from-primary to-[#0D9488] hover:to-teal-500 text-white rounded-full shadow-xl shadow-primary/30 flex items-center justify-center border-[6px] border-[#F5F8F8] dark:border-[#102222] transition-all duration-300 hover:scale-105 active:scale-95 group relative"
          >
            <Icon name="qr_code_scanner" size={32} className="relative z-10" />
          </button>
          <span className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">Scan</span>
        </div>

        <div className="flex gap-10 pr-4">
          <button 
             onClick={() => onNavigate(Screen.MAP)}
             className={`flex flex-col items-center gap-1 group ${getIconColor(Screen.MAP)}`}
          >
            <Icon name="map" size={26} className="transition-transform group-hover:scale-110" />
            {currentScreen === Screen.MAP && (
               <span className="w-1 h-1 bg-primary rounded-full mt-0.5"></span>
            )}
          </button>
          <button 
            onClick={() => onNavigate(Screen.SETTINGS)}
            className={`flex flex-col items-center gap-1 group ${getIconColor(Screen.SETTINGS)}`}
          >
            <Icon name="settings" size={26} className="transition-transform group-hover:scale-110" />
            {currentScreen === Screen.SETTINGS && (
               <span className="w-1 h-1 bg-primary rounded-full mt-0.5"></span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};