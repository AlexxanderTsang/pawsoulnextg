import React from 'react';
import { Screen } from '../types';
import { Icon } from '../components/Icon';

interface Props {
  onNavigate: (screen: Screen) => void;
}

export const WelcomeScreen: React.FC<Props> = ({ onNavigate }) => {
  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-background">
      {/* Background Gradient */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_120%,rgba(52,167,178,0.15)_0%,rgba(245,245,244,0)_60%)] z-0"></div>

      <div className="relative flex-1 w-full flex flex-col z-10">
        {/* Header */}
        <div className="absolute top-0 left-0 w-full p-6 pt-12 flex items-center justify-between z-20">
          <div className="flex items-center gap-2 bg-white/80 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/20 shadow-sm">
            <Icon name="pets" className="text-primary text-xl" />
            <span className="text-xs font-bold tracking-wide uppercase text-gray-900">PawSoul</span>
          </div>
          <div className="w-8 h-1 bg-gray-300/50 rounded-full"></div>
        </div>

        {/* Hero Image */}
        <div className="w-full h-full p-4 pb-0 flex flex-col">
          <div className="relative flex-1 w-full rounded-t-[2.5rem] rounded-b-[2.5rem] overflow-hidden shadow-lg group">
            <img 
              src="https://images.unsplash.com/photo-1552053831-71594a27632d?q=80&w=600&auto=format&fit=crop" 
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              alt="Golden retriever dog" 
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent"></div>
            
            {/* Floating Card */}
            <div className="absolute bottom-6 right-6 bg-white/90 backdrop-blur-md p-3 rounded-2xl shadow-lg border border-white/40 flex items-center gap-3 animate-bounce" style={{ animationDuration: '3s' }}>
              <div className="bg-green-100 p-1.5 rounded-full flex items-center justify-center">
                <Icon name="ecg_heart" className="text-green-600 text-lg" filled />
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] uppercase font-bold text-gray-400">Wellness Score</span>
                <span className="text-sm font-bold text-gray-900">98% Optimal</span>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="relative w-full z-10 flex flex-col px-6 pt-6 pb-10 bg-background">
          <h1 className="text-gray-900 tracking-tight text-[32px] font-extrabold leading-[1.15] text-center mb-4">
            Healthier pets,<br/>happier lives.
          </h1>
          <p className="text-gray-500 text-base font-medium leading-relaxed text-center mb-8 px-2">
            To help pet parents give their companions longer, healthier, and happier lives through smarter, proactive care.
          </p>
          
          <div className="flex flex-col gap-3 w-full">
            <button 
              onClick={() => onNavigate(Screen.LOGIN)}
              className="relative w-full cursor-pointer flex items-center justify-center overflow-hidden rounded-xl h-14 bg-primary text-white text-lg font-bold shadow-lg shadow-primary/30 transition-all active:scale-[0.98] hover:shadow-primary/50 group"
            >
              <span className="relative z-10 flex items-center gap-2">
                Get Started
                <Icon name="arrow_forward" className="text-[20px] transition-transform group-hover:translate-x-1" />
              </span>
            </button>
            <button 
              onClick={() => onNavigate(Screen.SIGN_IN)}
              className="w-full cursor-pointer flex items-center justify-center rounded-xl h-12 bg-transparent text-gray-900 text-sm font-bold hover:bg-black/5 transition-colors"
            >
              I already have an account
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};