import React, { useMemo } from 'react';
import { Screen, Pet } from '../types';
import { Icon } from '../components/Icon';
import { getActiveDetectorDevice } from '../lib/userLocalData';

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

export const BiomarkerScan: React.FC<Props> = ({ onNavigate, selectedPetId, pets, userId }) => {
  const currentPet = pets.find((pet) => pet.id === selectedPetId) || pets[0] || FALLBACK_PET;

  const activeDevice = useMemo(() => getActiveDetectorDevice(userId), [userId]);
  const hasConnectedDevice = Boolean(activeDevice);

  return (
    <div className="h-full w-full bg-background flex flex-col relative overflow-hidden">
      <div className="px-6 pt-4 pb-2 flex items-center justify-between shrink-0 z-10 bg-background/95 backdrop-blur-sm">
        <button
          onClick={() => onNavigate(Screen.PET_DETAILED_DASH)}
          className="w-12 h-12 rounded-full bg-white flex items-center justify-center shadow-sm hover:bg-gray-50 active:bg-gray-100 transition"
          aria-label="Back"
        >
          <Icon name="arrow_back_ios_new" className="text-gray-900" />
        </button>
        <h1 className="text-lg font-bold text-gray-900">Biomarker Scan</h1>
        <button
          onClick={() => onNavigate(Screen.CONNECT_DEVICE)}
          className="h-10 px-3 rounded-full bg-white border border-gray-200 text-xs font-bold text-gray-700"
        >
          Detector
        </button>
      </div>

      <div className="flex-1 px-6 flex flex-col items-center space-y-6 relative overflow-y-auto no-scrollbar pt-2 pb-40">
        <div className={`px-5 py-2 rounded-full flex items-center space-x-2 text-sm font-bold shadow-sm mt-2 ${hasConnectedDevice ? 'bg-emerald-50 text-emerald-700' : 'bg-orange-50 text-orange-700'}`}>
          <div className="relative flex items-center justify-center w-3 h-3 mr-1">
            <span className={`w-2 h-2 rounded-full ${hasConnectedDevice ? 'bg-emerald-500' : 'bg-orange-500'}`}></span>
          </div>
          <span>{hasConnectedDevice ? `Connected: ${activeDevice?.name}` : 'No detector connected'}</span>
        </div>

        <div className="relative w-64 h-64 flex items-center justify-center shrink-0">
          <div className="absolute inset-0 rounded-full border-4 border-white shadow-soft"></div>
          <div className={`absolute inset-4 rounded-full border border-dashed ${hasConnectedDevice ? 'border-[#0ABAB5]/30 animate-[spin_10s_linear_infinite]' : 'border-orange-300/50'}`}></div>
          <div className={`absolute inset-0 rounded-full ${hasConnectedDevice ? 'bg-[#0ABAB5]/5 animate-pulse' : 'bg-orange-100/40'}`}></div>

          <div className="w-48 h-48 bg-white rounded-full shadow-[0_8px_30px_-4px_rgba(0,0,0,0.05)] flex flex-col items-center justify-center relative z-10 border border-gray-50">
            <div className={`mb-2 p-3 rounded-full ${hasConnectedDevice ? 'text-[#0ABAB5] bg-[#0ABAB5]/10' : 'text-orange-500 bg-orange-100'}`}>
              <Icon name={hasConnectedDevice ? 'sensors' : 'bluetooth_disabled'} size={36} />
            </div>
            <p className="text-gray-900 font-bold text-lg">{hasConnectedDevice ? 'Ready to Scan' : 'Connect Detector'}</p>
            <p className="text-gray-400 text-xs mt-1 font-medium">Glucose & Cortisol</p>
          </div>
        </div>

        {!hasConnectedDevice && (
          <div className="w-full bg-orange-50/60 rounded-2xl p-4 border border-orange-200">
            <h3 className="font-bold text-orange-800 mb-2 flex items-center gap-2">
              <Icon name="tips_and_updates" size={18} />
              Before your first scan
            </h3>
            <ol className="space-y-2 text-sm text-orange-700">
              <li>1. Turn on your biomarker detector.</li>
              <li>2. Open <strong>Detector</strong> and connect a device.</li>
              <li>3. Return here and start scan.</li>
            </ol>
            <button
              onClick={() => onNavigate(Screen.CONNECT_DEVICE)}
              className="mt-3 w-full h-10 rounded-xl bg-orange-500 text-white text-sm font-bold"
            >
              Find Detector
            </button>
          </div>
        )}

        <div className="w-full bg-blue-50/50 rounded-2xl p-5 border-2 border-blue-200 mb-4">
          <h3 className="font-bold text-gray-900 mb-4 flex items-center">
            <Icon name="info" className="text-blue-500 mr-2 text-xl" />
            Instructions
          </h3>
          <ul className="space-y-4">
            <li className="flex items-start">
              <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-xs font-bold mr-3 mt-0.5 shrink-0 shadow-sm border border-blue-200">1</div>
              <div className="text-sm text-gray-600 leading-snug font-medium">
                <span className="font-bold text-gray-800 block mb-0.5">Connect</span>
                Turn on detector and connect it in the app.
              </div>
            </li>
            <li className="flex items-start">
              <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-xs font-bold mr-3 mt-0.5 shrink-0 shadow-sm border border-blue-200">2</div>
              <div className="text-sm text-gray-600 leading-snug font-medium">
                <span className="font-bold text-gray-800 block mb-0.5">Collect</span>
                Use test strip to collect saliva sample.
              </div>
            </li>
            <li className="flex items-start">
              <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-xs font-bold mr-3 mt-0.5 shrink-0 shadow-sm border border-blue-200">3</div>
              <div className="text-sm text-gray-600 leading-snug font-medium">
                <span className="font-bold text-gray-800 block mb-0.5">Insert</span>
                Insert strip into detector and begin test.
              </div>
            </li>
          </ul>
        </div>
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-6 bg-white pb-10 rounded-t-[2.5rem] shadow-[0_-10px_40px_-10px_rgba(0,0,0,0.05)] z-20">
        <div className="flex items-center justify-between mb-6 px-4">
          <div className="flex flex-col">
            <span className="text-[10px] text-gray-400 uppercase tracking-widest font-bold mb-1">Selected Pet</span>
            <div className="flex items-center">
              <div className="w-8 h-8 rounded-full bg-gray-200 mr-3 border-2 border-white shadow-sm overflow-hidden">
                {currentPet.image ? (
                  <img src={currentPet.image} alt={currentPet.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gray-100"><Icon name="pets" className="text-gray-400 text-xs" /></div>
                )}
              </div>
              <span className="font-extrabold text-gray-900 text-lg">{currentPet.name}</span>
            </div>
          </div>
          <div className="h-8 w-px bg-gray-100 mx-2"></div>
          <div className="flex flex-col items-end">
            <span className="text-[10px] text-gray-400 uppercase tracking-widest font-bold mb-1">Detector</span>
            <div className="flex items-center text-emerald-500 font-bold text-base">
              <Icon name="memory" size={16} className="mr-1" />
              {activeDevice?.batteryLevel !== undefined ? `${activeDevice.batteryLevel}%` : hasConnectedDevice ? 'Ready' : '--'}
            </div>
          </div>
        </div>

        <button
          onClick={() => (hasConnectedDevice ? onNavigate(Screen.SCAN_RESULTS) : onNavigate(Screen.CONNECT_DEVICE))}
          className="w-full bg-[#0ABAB5] hover:bg-[#009691] text-white font-bold text-lg py-4 rounded-2xl shadow-lg shadow-[#0ABAB5]/30 active:scale-[0.98] transition-all transform flex items-center justify-center group disabled:opacity-50"
        >
          <span className="flex items-center gap-2">
            {hasConnectedDevice ? 'Start Scan' : 'Connect Detector First'}
          </span>
        </button>
      </div>
    </div>
  );
};
