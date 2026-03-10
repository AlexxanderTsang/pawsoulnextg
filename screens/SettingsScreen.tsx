import React, { useState } from 'react';
import { Screen } from '../types';
import { Icon } from '../components/Icon';

interface Props {
  onNavigate: (screen: Screen) => void;
  onLogout?: () => void;
  userEmail?: string;
}

export const SettingsScreen: React.FC<Props> = ({ onNavigate, onLogout, userEmail }) => {
  const [showDeviceModal, setShowDeviceModal] = useState(false);

  return (
    <div className="h-full w-full bg-[#f5f8f8] dark:bg-[#102222] flex flex-col relative text-gray-800 dark:text-gray-100 font-sans">
      {/* Status Bar */}
      <div className="h-12 px-6 flex justify-between items-center z-20 bg-[#f5f8f8] dark:bg-[#102222] flex-shrink-0">
        <span className="font-bold text-sm tracking-wide text-gray-800 dark:text-white">9:41</span>
        <div className="flex gap-2 text-sm text-gray-800 dark:text-white">
          <Icon name="signal_cellular_alt" size={18} />
          <Icon name="wifi" size={18} />
          <Icon name="battery_full" size={18} />
        </div>
      </div>

      <header className="px-6 py-4 flex items-center justify-between flex-shrink-0">
        <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white tracking-tight">App Settings</h1>
      </header>

      <main className="flex-1 overflow-y-auto px-6 pb-32 no-scrollbar pt-2">
        {/* Profile Card */}
        <section className="mb-8">
          <div className="bg-white dark:bg-[#1F2937] rounded-3xl p-5 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.04)] flex items-center justify-between border border-transparent dark:border-gray-800">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-gradient-to-tr from-[#0ABAB5] to-[#0D9488] flex items-center justify-center text-white shadow-lg shadow-teal-500/20">
                <span className="text-xl font-bold">AJ</span>
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">PawSoul User</h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">{userEmail || 'user@pawsoul.local'}</p>
              </div>
            </div>
            <button 
                onClick={() => {
                  onLogout?.();
                  onNavigate(Screen.WELCOME);
                }}
                className="h-9 px-4 rounded-xl bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 text-xs font-bold hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors"
            >
                Logout
            </button>
          </div>
        </section>

        {/* Account Section */}
        <section className="mb-6">
          <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3 ml-2">Account</h3>
          <div className="bg-white dark:bg-[#1F2937] rounded-2xl shadow-[0_8px_30px_-4px_rgba(0,0,0,0.04)] overflow-hidden">
            <button className="w-full flex items-center justify-between p-4 border-b border-gray-50 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors group text-left">
              <div className="flex items-center gap-4">
                <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-500 flex items-center justify-center">
                  <Icon name="person" size={20} />
                </div>
                <span className="font-semibold text-gray-800 dark:text-white text-sm">Profile Information</span>
              </div>
              <Icon name="chevron_right" className="text-gray-300 dark:text-gray-600 group-hover:text-[#0ABAB5] transition-colors" size={20} />
            </button>
            <button className="w-full flex items-center justify-between p-4 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors group text-left">
              <div className="flex items-center gap-4">
                <div className="w-9 h-9 rounded-full bg-amber-50 dark:bg-amber-900/20 text-amber-500 flex items-center justify-center">
                  <Icon name="stars" size={20} />
                </div>
                <div className="flex flex-col">
                  <span className="font-semibold text-gray-800 dark:text-white text-sm">Subscription</span>
                  <span className="text-[10px] text-[#0ABAB5] font-bold">Pro Active</span>
                </div>
              </div>
              <Icon name="chevron_right" className="text-gray-300 dark:text-gray-600 group-hover:text-[#0ABAB5] transition-colors" size={20} />
            </button>
          </div>
        </section>

        {/* App Settings Section */}
        <section className="mb-6">
          <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3 ml-2">App Settings</h3>
          <div className="bg-white dark:bg-[#1F2937] rounded-2xl shadow-[0_8px_30px_-4px_rgba(0,0,0,0.04)] overflow-hidden">
            <button className="w-full flex items-center justify-between p-4 border-b border-gray-50 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors group text-left">
              <div className="flex items-center gap-4">
                <div className="w-9 h-9 rounded-full bg-purple-50 dark:bg-purple-900/20 text-purple-500 flex items-center justify-center">
                  <Icon name="notifications" size={20} />
                </div>
                <span className="font-semibold text-gray-800 dark:text-white text-sm">Notifications</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500"></span>
                <Icon name="chevron_right" className="text-gray-300 dark:text-gray-600 group-hover:text-[#0ABAB5] transition-colors" size={20} />
              </div>
            </button>
            <button className="w-full flex items-center justify-between p-4 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors group text-left">
              <div className="flex items-center gap-4">
                <div className="w-9 h-9 rounded-full bg-teal-50 dark:bg-teal-900/20 text-teal-600 flex items-center justify-center">
                  <Icon name="straighten" size={20} />
                </div>
                <span className="font-semibold text-gray-800 dark:text-white text-sm">Units</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-gray-400">mg/dL</span>
                <Icon name="chevron_right" className="text-gray-300 dark:text-gray-600 group-hover:text-[#0ABAB5] transition-colors" size={20} />
              </div>
            </button>
          </div>
        </section>

        {/* Hardware Section */}
        <section className="mb-6">
          <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3 ml-2">Hardware</h3>
          <div className="bg-white dark:bg-[#1F2937] rounded-2xl shadow-[0_8px_30px_-4px_rgba(0,0,0,0.04)] overflow-hidden">
            <button 
                onClick={() => setShowDeviceModal(true)}
                className="w-full flex items-center justify-between p-4 border-b border-gray-50 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors group text-left"
            >
              <div className="flex items-center gap-4">
                <div className="w-9 h-9 rounded-full bg-emerald-50 dark:bg-emerald-900/20 text-emerald-500 flex items-center justify-center">
                  <Icon name="watch" size={20} />
                </div>
                <span className="font-semibold text-gray-800 dark:text-white text-sm">Manage Devices</span>
              </div>
              <Icon name="chevron_right" className="text-gray-300 dark:text-gray-600 group-hover:text-[#0ABAB5] transition-colors" size={20} />
            </button>
            <button className="w-full flex items-center justify-between p-4 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors group text-left">
              <div className="flex items-center gap-4">
                <div className="w-9 h-9 rounded-full bg-rose-50 dark:bg-rose-900/20 text-rose-500 flex items-center justify-center">
                  <Icon name="tune" size={20} />
                </div>
                <span className="font-semibold text-gray-800 dark:text-white text-sm">Calibration</span>
              </div>
              <Icon name="chevron_right" className="text-gray-300 dark:text-gray-600 group-hover:text-[#0ABAB5] transition-colors" size={20} />
            </button>
          </div>
        </section>

        {/* Support Section */}
        <section className="mb-8">
          <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3 ml-2">Support</h3>
          <div className="bg-white dark:bg-[#1F2937] rounded-2xl shadow-[0_8px_30px_-4px_rgba(0,0,0,0.04)] overflow-hidden">
            <button className="w-full flex items-center justify-between p-4 border-b border-gray-50 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors group text-left">
              <div className="flex items-center gap-4">
                <div className="w-9 h-9 rounded-full bg-indigo-50 dark:bg-indigo-900/20 text-indigo-500 flex items-center justify-center">
                  <Icon name="help" size={20} />
                </div>
                <span className="font-semibold text-gray-800 dark:text-white text-sm">Help Center</span>
              </div>
              <Icon name="chevron_right" className="text-gray-300 dark:text-gray-600 group-hover:text-[#0ABAB5] transition-colors" size={20} />
            </button>
            <button className="w-full flex items-center justify-between p-4 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors group text-left">
              <div className="flex items-center gap-4">
                <div className="w-9 h-9 rounded-full bg-cyan-50 dark:bg-cyan-900/20 text-cyan-500 flex items-center justify-center">
                  <Icon name="mail" size={20} />
                </div>
                <span className="font-semibold text-gray-800 dark:text-white text-sm">Contact Us</span>
              </div>
              <Icon name="chevron_right" className="text-gray-300 dark:text-gray-600 group-hover:text-[#0ABAB5] transition-colors" size={20} />
            </button>
          </div>
          <div className="mt-6 text-center">
            <p className="text-[10px] text-gray-400 font-medium">PawSoul App v2.4.0</p>
          </div>
        </section>
      </main>

      {/* Device Info Modal */}
      {showDeviceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200" onClick={() => setShowDeviceModal(false)}>
            <div className="bg-white dark:bg-[#1F2937] w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in zoom-in-95 duration-200 relative" onClick={(e) => e.stopPropagation()}>
                <button 
                    onClick={() => setShowDeviceModal(false)}
                    className="absolute top-4 right-4 p-2 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
                >
                    <Icon name="close" size={20} />
                </button>
                
                <div className="flex flex-col items-center text-center">
                    <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-900/20 text-emerald-500 flex items-center justify-center mb-4">
                        <Icon name="watch" size={32} />
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-1">Bio-Tracker</h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">Connected Device Information</p>
                    
                    <div className="w-full bg-gray-50 dark:bg-gray-800 rounded-xl p-4 mb-2 flex items-center justify-between border border-gray-100 dark:border-gray-700">
                        <div className="flex flex-col items-start">
                            <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Machine ID</span>
                            <span className="font-mono text-base font-bold text-gray-800 dark:text-gray-200 tracking-wide">BIO-TRK-7829-XJ</span>
                        </div>
                         <button 
                            className="p-2 text-[#0ABAB5] hover:bg-[#0ABAB5]/10 rounded-lg transition-colors active:scale-95" 
                            title="Copy"
                            onClick={() => {
                                navigator.clipboard.writeText('BIO-TRK-7829-XJ');
                            }}
                         >
                            <Icon name="content_copy" size={20} />
                        </button>
                    </div>
                    
                     <div className="w-full bg-gray-50 dark:bg-gray-800 rounded-xl p-4 flex items-center justify-between border border-gray-100 dark:border-gray-700">
                        <div className="flex flex-col items-start">
                             <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Status</span>
                             <span className="text-sm font-bold text-emerald-500 flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                Connected
                             </span>
                        </div>
                        <div className="flex flex-col items-end">
                             <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Battery</span>
                             <span className="text-sm font-bold text-gray-800 dark:text-gray-200">84%</span>
                        </div>
                    </div>

                    <button 
                        onClick={() => setShowDeviceModal(false)}
                        className="mt-6 w-full py-3 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-900 dark:text-white font-bold rounded-xl transition-colors"
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
};
