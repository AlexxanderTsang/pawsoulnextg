import React, { useState } from 'react';
import { Screen } from '../types';
import { Icon } from '../components/Icon';

interface Props {
  onNavigate: (screen: Screen) => void;
}

export const MapScreen: React.FC<Props> = ({ onNavigate }) => {
  const [activeFilter, setActiveFilter] = useState('Vets');

  return (
    <div className="h-full w-full bg-[#f5f8f8] dark:bg-[#102222] flex flex-col relative overflow-hidden text-gray-800 dark:text-gray-100 font-sans">
      
      {/* Status Bar */}
      <div className="h-12 px-6 flex justify-between items-center z-50 bg-[#f5f8f8]/80 backdrop-blur-md dark:bg-[#102222]/80 flex-shrink-0 absolute top-0 w-full pointer-events-none">
        <span className="font-bold text-sm tracking-wide text-gray-800 dark:text-white">9:41</span>
        <div className="flex gap-2 text-sm text-gray-800 dark:text-white">
          <Icon name="signal_cellular_alt" size={18} />
          <Icon name="wifi" size={18} />
          <Icon name="battery_full" size={18} />
        </div>
      </div>

      <main className="flex-1 relative w-full h-full overflow-hidden bg-gray-200 dark:bg-gray-800">
        {/* 
            NOTE: This SVG background acts as a placeholder for a real Map interface (e.g., Mapbox GL JS).
            To integrate Mapbox:
            1. Replace this SVG div with a container for the map instance.
            2. Initialize 'mapbox-gl' in a useEffect hook.
            3. Use the Z-index layering here to keep the UI elements (Search, Cards) on top of the map canvas.
        */}
        <div className="absolute inset-0 z-0">
          <svg className="w-full h-full bg-[#E5E9EB] dark:bg-gray-800" preserveAspectRatio="xMidYMid slice" viewBox="0 0 400 800">
            <path className="fill-blue-100 dark:fill-blue-900/20" d="M-10,650 C150,630 200,700 300,670 C400,640 410,600 420,610 L420,810 L-10,810 Z"></path>
            <path className="fill-[#D1FAE5] dark:fill-green-900/20" d="M0,0 L180,0 L180,250 L0,300 Z"></path>
            <rect className="fill-[#D1FAE5] dark:fill-green-900/20" height="150" rx="20" width="120" x="280" y="350"></rect>
            <g className="stroke-white dark:stroke-gray-700" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="20">
              <path d="M80,-10 L80,810"></path>
              <path d="M220,-10 L220,810"></path>
              <path d="M360,-10 L360,600"></path>
              <path d="M-10,150 L410,150"></path>
              <path d="M-10,350 L410,350"></path>
              <path d="M-10,550 L410,550"></path>
              <path d="M220,350 C220,450 360,450 360,550"></path>
            </g>
            <g className="stroke-white dark:stroke-gray-700" fill="none" strokeWidth="10">
              <path d="M-10,70 L80,70"></path>
              <path d="M80,250 L220,250"></path>
            </g>
            <rect className="fill-gray-100 dark:fill-gray-700/50" height="70" width="110" x="95" y="165"></rect>
            <rect className="fill-gray-100 dark:fill-gray-700/50" height="80" width="110" x="95" y="255"></rect>
            <rect className="fill-gray-100 dark:fill-gray-700/50" height="170" width="110" x="235" y="165"></rect>
          </svg>
        </div>

        {/* Top Controls */}
        <div className="absolute top-14 left-0 right-0 z-30 px-6">
          {/* Search Bar */}
          <div className="bg-white dark:bg-[#1F2937] rounded-2xl shadow-[0_8px_30px_-4px_rgba(0,0,0,0.04)] p-3 flex items-center gap-3 border border-gray-100 dark:border-gray-700">
            <Icon name="search" className="text-gray-400" />
            <input 
                className="flex-1 bg-transparent border-none focus:ring-0 text-sm p-0 text-gray-800 dark:text-white placeholder-gray-400 outline-none" 
                placeholder="Search Vets, Parks..." 
                type="text"
            />
            <div className="w-px h-6 bg-gray-200 dark:bg-gray-700 mx-1"></div>
            <button className="p-1 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 text-[#0ABAB5] transition-colors">
                <Icon name="tune" size={22} />
            </button>
          </div>

          {/* Filter Chips */}
          <div className="flex gap-2 mt-3 overflow-x-auto no-scrollbar pb-2 pl-1">
            <button 
                onClick={() => setActiveFilter('Vets')}
                className={`px-3.5 py-2 text-xs font-bold rounded-xl shadow-md whitespace-nowrap flex items-center gap-1.5 transform transition-all ${activeFilter === 'Vets' ? 'bg-[#0ABAB5] text-white scale-105 shadow-[#0ABAB5]/20' : 'bg-white dark:bg-[#1F2937] text-gray-600 dark:text-gray-300 border border-gray-100 dark:border-gray-700 hover:bg-gray-50'}`}
            >
              <Icon name="local_hospital" size={16} />
              Vets
            </button>
            <button 
                onClick={() => setActiveFilter('Parks')}
                className={`px-3.5 py-2 text-xs font-bold rounded-xl shadow-sm whitespace-nowrap flex items-center gap-1.5 transition-all border ${activeFilter === 'Parks' ? 'bg-[#0ABAB5] text-white border-transparent' : 'bg-white dark:bg-[#1F2937] text-gray-600 dark:text-gray-300 border-gray-100 dark:border-gray-700 hover:bg-gray-50'}`}
            >
              <Icon name="park" size={16} className={activeFilter === 'Parks' ? 'text-white' : 'text-green-500'} />
              Parks
            </button>
            <button 
                onClick={() => setActiveFilter('Stores')}
                className={`px-3.5 py-2 text-xs font-bold rounded-xl shadow-sm whitespace-nowrap flex items-center gap-1.5 transition-all border ${activeFilter === 'Stores' ? 'bg-[#0ABAB5] text-white border-transparent' : 'bg-white dark:bg-[#1F2937] text-gray-600 dark:text-gray-300 border-gray-100 dark:border-gray-700 hover:bg-gray-50'}`}
            >
              <Icon name="storefront" size={16} className={activeFilter === 'Stores' ? 'text-white' : 'text-orange-500'} />
              Stores
            </button>
            <button className="px-3.5 py-2 bg-white dark:bg-[#1F2937] text-gray-600 dark:text-gray-300 border border-gray-100 dark:border-gray-700 text-xs font-bold rounded-xl shadow-sm whitespace-nowrap flex items-center gap-1.5 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
              <Icon name="pets" size={16} className="text-blue-500" />
              Grooming
            </button>
          </div>
        </div>

        {/* Map Markers Overlay */}
        <div className="absolute inset-0 z-10 pointer-events-none">
            
            {/* User Location */}
            <div className="absolute top-[55%] left-[45%] transform -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
                <div className="w-20 h-20 bg-[#0ABAB5]/20 rounded-full animate-pulse absolute"></div>
                <div className="w-5 h-5 bg-[#0ABAB5] rounded-full border-[3px] border-white dark:border-[#1F2937] shadow-md relative z-10"></div>
                <div className="absolute w-24 h-24 bg-gradient-to-t from-[#0ABAB5]/0 to-[#0ABAB5]/10 rounded-full transform -rotate-12 opacity-50" style={{ clipPath: 'polygon(50% 0%, 0% 100%, 100% 100%)' }}></div>
            </div>

            {/* Marker 1: Central Vet */}
            <div className="absolute top-[38%] left-[60%] transform -translate-x-1/2 -translate-y-full flex flex-col items-center group pointer-events-auto cursor-pointer z-20">
                <div className="bg-white dark:bg-[#1F2937] px-3 py-1.5 rounded-lg shadow-md mb-2 transform transition-transform animate-[bounce_2s_infinite]">
                    <span className="text-[10px] font-bold text-gray-800 dark:text-white">Central Vet</span>
                    <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-white dark:bg-[#1F2937] transform rotate-45"></div>
                </div>
                <div className="relative transform hover:scale-110 transition-transform drop-shadow-md">
                    <Icon name="location_on" className="text-6xl text-[#0ABAB5]" />
                    <Icon name="local_hospital" className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-2/3 text-white text-[24px]" />
                </div>
            </div>

            {/* Marker 2: Park */}
            <div className="absolute top-[25%] left-[20%] transform -translate-x-1/2 -translate-y-full flex flex-col items-center group pointer-events-auto cursor-pointer opacity-90 hover:opacity-100 hover:z-20 transition-all">
                <div className="bg-white dark:bg-[#1F2937] px-2 py-1 rounded shadow-sm mb-1 opacity-0 group-hover:opacity-100 transition-opacity absolute -top-8 whitespace-nowrap">
                    <span className="text-[10px] font-bold">Sunny Paws Park</span>
                </div>
                <div className="relative transform hover:scale-110 transition-transform drop-shadow-md">
                    <Icon name="location_on" className="text-[40px] text-green-500" />
                    <Icon name="park" className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-2/3 text-white text-[18px]" />
                </div>
            </div>

            {/* Marker 3: Store */}
            <div className="absolute top-[48%] left-[80%] transform -translate-x-1/2 -translate-y-full flex flex-col items-center group pointer-events-auto cursor-pointer opacity-90 hover:opacity-100 hover:z-20 transition-all">
                <div className="bg-white dark:bg-[#1F2937] px-2 py-1 rounded shadow-sm mb-1 opacity-0 group-hover:opacity-100 transition-opacity absolute -top-8 whitespace-nowrap">
                    <span className="text-[10px] font-bold">Paws & Whiskers</span>
                </div>
                <div className="relative transform hover:scale-110 transition-transform drop-shadow-md">
                    <Icon name="location_on" className="text-[40px] text-orange-500" />
                    <Icon name="storefront" className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-2/3 text-white text-[18px]" />
                </div>
            </div>
        </div>

        {/* Bottom Carousel Cards */}
        <div className="absolute bottom-28 left-0 w-full z-20 pb-0">
          <div className="flex gap-4 px-6 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-4">
            
            {/* Card 1 */}
            <div className="snap-center shrink-0 w-[290px] bg-white dark:bg-[#1F2937] rounded-[1.5rem] p-4 shadow-xl border border-teal-100 dark:border-teal-900/30 relative">
                <div className="absolute top-4 right-4 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-[10px] font-bold px-2 py-1 rounded-full flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
                    Open Now
                </div>
                <div className="flex items-start gap-3 mb-3">
                    <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-900/20 flex items-center justify-center text-[#0ABAB5] flex-shrink-0">
                        <Icon name="local_hospital" />
                    </div>
                    <div className="pt-0.5 pr-12">
                        <h3 className="font-bold text-gray-900 dark:text-white text-sm leading-tight">Central Vet Clinic</h3>
                        <div className="flex items-center gap-1 text-[11px] text-gray-500 mt-1">
                            <span className="text-orange-400 flex items-center font-bold">
                                4.8 <Icon name="star" size={12} className="ml-0.5" filled />
                            </span>
                            <span className="text-gray-300">•</span>
                            <span>Veterinarian</span>
                        </div>
                    </div>
                </div>
                <div className="flex justify-between items-end border-t border-gray-50 dark:border-gray-800 pt-3 mt-1">
                    <div className="flex flex-col gap-0.5">
                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">Distance</span>
                        <span className="text-xs font-extrabold text-gray-800 dark:text-gray-200">0.8 mi</span>
                    </div>
                    <button className="h-9 px-5 bg-[#0ABAB5] hover:bg-teal-600 active:scale-95 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-lg shadow-[#0ABAB5]/25">
                        Route
                        <Icon name="near_me" size={16} />
                    </button>
                </div>
            </div>

            {/* Card 2 */}
            <div className="snap-center shrink-0 w-[290px] bg-white dark:bg-[#1F2937] rounded-[1.5rem] p-4 shadow-soft border border-transparent dark:border-gray-800 opacity-90 scale-95 origin-center">
                <div className="flex items-start gap-3 mb-3">
                    <div className="w-12 h-12 rounded-2xl bg-orange-50 dark:bg-orange-900/20 flex items-center justify-center text-orange-500 flex-shrink-0">
                        <Icon name="storefront" />
                    </div>
                    <div className="pt-0.5">
                        <h3 className="font-bold text-gray-900 dark:text-white text-sm">Paws & Whiskers</h3>
                        <div className="flex items-center gap-1 text-[11px] text-gray-500 mt-1">
                            <span className="text-orange-400 flex items-center font-bold">
                                4.5 <Icon name="star" size={12} className="ml-0.5" filled />
                            </span>
                            <span className="text-gray-300">•</span>
                            <span>Pet Store</span>
                        </div>
                    </div>
                </div>
                <div className="flex justify-between items-end border-t border-gray-50 dark:border-gray-800 pt-3 mt-1">
                    <div className="flex flex-col gap-0.5">
                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">Distance</span>
                        <span className="text-xs font-extrabold text-gray-800 dark:text-gray-200">1.2 mi</span>
                    </div>
                    <button className="h-9 w-9 bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 rounded-full flex items-center justify-center hover:bg-gray-200 transition-colors">
                        <Icon name="arrow_forward" size={18} />
                    </button>
                </div>
            </div>

          </div>
        </div>

      </main>
    </div>
  );
};