import React, { useEffect, useMemo, useState } from 'react';
import { Screen } from '../types';
import { Icon } from '../components/Icon';
import {
  getDetectorDevices,
  saveDetectorDevice,
  setActiveDetectorDevice,
  LocalDetectorDevice
} from '../lib/userLocalData';

interface Props {
  onNavigate: (screen: Screen) => void;
  userId?: string;
}

function normalizeSignal(): LocalDetectorDevice['signal'] {
  const random = Math.random();
  if (random > 0.66) {
    return 'Strong';
  }
  if (random > 0.33) {
    return 'Good';
  }
  return 'Fair';
}

export const ConnectDevice: React.FC<Props> = ({ onNavigate, userId }) => {
  const [devices, setDevices] = useState<LocalDetectorDevice[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const supportsBluetooth = useMemo(() => {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }, []);

  const refreshDevices = () => {
    setDevices(getDetectorDevices(userId));
  };

  useEffect(() => {
    refreshDevices();
  }, [userId]);

  const handleConnect = (deviceId: string) => {
    setActiveDetectorDevice(userId, deviceId);
    refreshDevices();
    onNavigate(Screen.BIOMARKER_SCAN);
  };

  const handleManualAdd = () => {
    const manualName = window.prompt('Enter detector name (for example: PawSoul Bio-Tracker):');
    if (!manualName || !manualName.trim()) {
      return;
    }

    saveDetectorDevice(userId, {
      id: `manual-${crypto.randomUUID()}`,
      name: manualName.trim(),
      source: 'manual',
      signal: 'Good',
      batteryLevel: 100
    });

    refreshDevices();
    setError(null);
  };

  const handleScanBluetooth = async () => {
    setError(null);

    if (!supportsBluetooth) {
      setError('Bluetooth scanning is not supported in this browser. You can still add your detector manually.');
      return;
    }

    setIsSearching(true);

    try {
      const bluetooth = (navigator as any).bluetooth;
      const selectedDevice = await bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['battery_service']
      });

      const fallbackId = `detector-${crypto.randomUUID().slice(0, 8)}`;
      const deviceId = selectedDevice.id || fallbackId;
      const displayName = selectedDevice.name?.trim() || `Bio-Tracker ${deviceId.slice(-4).toUpperCase()}`;

      saveDetectorDevice(userId, {
        id: deviceId,
        name: displayName,
        source: 'bluetooth',
        signal: normalizeSignal()
      });

      refreshDevices();
    } catch (scanError: any) {
      if (scanError?.name === 'NotFoundError') {
        setError('No detector selected. Please keep your detector on and try again.');
      } else if (scanError?.name === 'NotAllowedError') {
        setError('Bluetooth permission was denied. Please allow access and retry.');
      } else {
        setError(scanError?.message || 'Unable to find a detector right now. Please retry.');
      }
    } finally {
      setIsSearching(false);
    }
  };

  const activeDevice = devices.find((device) => device.isActive);

  return (
    <div className="h-full w-full bg-background flex flex-col relative">
      <header className="flex items-center p-4 pb-2 justify-between z-10">
        <button
          onClick={() => onNavigate(Screen.PET_DETAILED_DASH)}
          className="flex w-12 h-12 shrink-0 items-center justify-center rounded-full hover:bg-gray-200 active:bg-gray-300 transition-colors"
          aria-label="Back"
        >
          <Icon name="arrow_back_ios_new" className="text-gray-900" />
        </button>
        <h2 className="text-gray-900 text-lg font-bold leading-tight tracking-tight flex-1 text-center">Connect Device</h2>
        <div className="w-12" />
      </header>

      <main className="flex-1 flex flex-col px-6 pt-4 pb-24 overflow-y-auto no-scrollbar">
        <div className="flex flex-col items-center mb-8">
          <h1 className="text-3xl font-extrabold text-gray-900 mb-2 text-center tracking-tight">Find your detector</h1>
          <p className="text-gray-500 text-base text-center max-w-[300px]">
            Turn on your Bio-Tracker and keep it nearby. You can scan via Bluetooth or add manually.
          </p>
        </div>

        <div className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase tracking-widest font-bold text-gray-400">Status</span>
            <span className="text-xs font-semibold text-gray-500">{supportsBluetooth ? 'Bluetooth Ready' : 'Bluetooth Unsupported'}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                void handleScanBluetooth();
              }}
              disabled={isSearching}
              className="w-full h-11 rounded-xl bg-[#0ABAB5] text-white text-sm font-bold disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSearching ? 'Searching...' : 'Scan Bluetooth'}
            </button>
            <button
              onClick={handleManualAdd}
              className="w-full h-11 rounded-xl border border-gray-200 text-gray-700 text-sm font-bold"
            >
              Add Manually
            </button>
          </div>

          {error && (
            <p className="mt-3 text-xs text-red-500 font-medium">{error}</p>
          )}
        </div>

        <div className="flex flex-col gap-3 mb-8">
          <p className="text-gray-500 text-sm font-bold px-1">Detected Devices</p>

          {devices.length === 0 && (
            <div className="bg-white rounded-xl p-4 border border-dashed border-gray-200 text-sm text-gray-500">
              No detector found yet. Tap <strong>Scan Bluetooth</strong> to search.
            </div>
          )}

          {devices.map((device) => (
            <div key={device.id} className={`flex items-center justify-between p-4 bg-white rounded-xl border-2 transition-all shadow-sm ${device.isActive ? 'border-primary' : 'border-transparent'}`}>
              <div className="flex items-center gap-4 min-w-0">
                <div className="size-10 bg-primary/10 rounded-full flex items-center justify-center text-primary shrink-0">
                  <Icon name="sensors" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-gray-900 truncate">{device.name}</h3>
                  <p className="text-xs text-gray-500">
                    Signal: {device.signal} • {device.source === 'bluetooth' ? 'Bluetooth' : 'Manual'}
                  </p>
                </div>
              </div>

              {device.isActive ? (
                <button
                  onClick={() => onNavigate(Screen.BIOMARKER_SCAN)}
                  className="bg-emerald-500 text-white px-3 py-2 rounded-lg text-sm font-bold"
                >
                  Connected
                </button>
              ) : (
                <button
                  onClick={() => handleConnect(device.id)}
                  className="bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg text-sm font-bold shadow-lg shadow-primary/20 transition-transform active:scale-95"
                >
                  Connect
                </button>
              )}
            </div>
          ))}
        </div>

        {activeDevice && (
          <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3 text-xs text-emerald-700 font-semibold">
            Active detector: {activeDevice.name}
          </div>
        )}
      </main>

      <div className="absolute bottom-8 w-full flex justify-center">
        <button
          onClick={() => onNavigate(Screen.PET_DETAILED_DASH)}
          className="text-gray-400 text-sm font-bold hover:text-gray-600 transition-colors p-4"
        >
          Skip for now
        </button>
      </div>
    </div>
  );
};
