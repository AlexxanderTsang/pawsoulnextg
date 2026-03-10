import React, { useEffect, useState } from 'react';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { LoginScreen } from './screens/LoginScreen';
import { SignInScreen } from './screens/SignInScreen';
import { CreateProfileScreen } from './screens/CreateProfileScreen';
import { PetDetailedDashboard } from './screens/PetDetailedDashboard';
import { ConnectDevice } from './screens/ConnectDevice';
import { BiomarkerScan } from './screens/BiomarkerScan';
import { ScanResults } from './screens/ScanResults';
import { ManagePetsScreen } from './screens/ManagePetsScreen';
import { WeeklyReport } from './screens/WeeklyReport';
import { HealthTrends } from './screens/HealthTrends';
import { JournalHistory } from './screens/JournalHistory';
import { JournalEntry } from './screens/JournalEntry';
import { MapScreen } from './screens/MapScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { BottomNav } from './components/BottomNav';
import { Screen, AuthUser, Pet } from './types';
import { fetchPets, verifySession } from './lib/api';

const App: React.FC = () => {
  type CreateProfileFlow = 'onboarding' | 'manage_pets';

  const [isSessionLoading, setIsSessionLoading] = useState(true);
  const [currentScreen, setCurrentScreen] = useState<Screen>(Screen.WELCOME);
  const [selectedPetId, setSelectedPetId] = useState<string>('');
  const [editingPetId, setEditingPetId] = useState<string | null>(null);
  const [createProfileFlow, setCreateProfileFlow] = useState<CreateProfileFlow>('onboarding');
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [pets, setPets] = useState<Pet[]>([]);
  const [isPetsLoading, setIsPetsLoading] = useState(false);

  const loadPets = async (token: string): Promise<Pet[]> => {
    setIsPetsLoading(true);
    try {
      const nextPets = await fetchPets(token);
      setPets(nextPets);
      setSelectedPetId((previousPetId) => {
        if (nextPets.length === 0) {
          return '';
        }
        return nextPets.some(pet => pet.id === previousPetId) ? previousPetId : nextPets[0].id;
      });
      return nextPets;
    } finally {
      setIsPetsLoading(false);
    }
  };

  useEffect(() => {
    const token = window.localStorage.getItem('pawsoul_auth_token');
    if (!token) {
      setIsSessionLoading(false);
      return;
    }
    setAuthToken(token);

    verifySession(token)
      .then(async (user) => {
        setAuthUser(user);
        try {
          const loadedPets = await loadPets(token);
          if (loadedPets.length > 0) {
            setCurrentScreen(Screen.PET_DETAILED_DASH);
          } else {
            setCreateProfileFlow('onboarding');
            setCurrentScreen(Screen.CREATE_PROFILE);
          }
        } catch {
          setCreateProfileFlow('onboarding');
          setCurrentScreen(Screen.CREATE_PROFILE);
        }
      })
      .catch(() => {
        window.localStorage.removeItem('pawsoul_auth_token');
        setAuthToken(null);
      })
      .finally(() => {
        setIsSessionLoading(false);
      });
  }, []);

  const setSession = async (payload: { token: string; user: AuthUser }) => {
    window.localStorage.setItem('pawsoul_auth_token', payload.token);
    setAuthToken(payload.token);
    setAuthUser(payload.user);
    try {
      const loadedPets = await loadPets(payload.token);
      if (loadedPets.length === 0) {
        setCreateProfileFlow('onboarding');
        setCurrentScreen(Screen.CREATE_PROFILE);
      }
    } catch {
      setCreateProfileFlow('onboarding');
      setCurrentScreen(Screen.CREATE_PROFILE);
    }
  };

  const handleLogout = () => {
    window.localStorage.removeItem('pawsoul_auth_token');
    setAuthToken(null);
    setAuthUser(null);
    setPets([]);
    setSelectedPetId('');
    setEditingPetId(null);
    setCreateProfileFlow('onboarding');
    setCurrentScreen(Screen.WELCOME);
  };

  const navigate = (screen: Screen) => {
    setCurrentScreen(screen);
    window.scrollTo(0, 0);
  };

  const handlePetSelect = (petId: string) => {
    setSelectedPetId(petId);
    navigate(Screen.PET_DETAILED_DASH);
  };

  const handleEditPet = (petId: string) => {
    setEditingPetId(petId);
    setCreateProfileFlow('manage_pets');
    navigate(Screen.CREATE_PROFILE);
  };

  const handleAddPet = () => {
    setEditingPetId(null);
    setCreateProfileFlow('manage_pets');
    navigate(Screen.CREATE_PROFILE);
  };

  const handlePetSaved = (savedPet: Pet) => {
    setPets((existingPets) => {
      const existingIndex = existingPets.findIndex(pet => pet.id === savedPet.id);
      if (existingIndex === -1) {
        return [savedPet, ...existingPets];
      }
      const nextPets = [...existingPets];
      nextPets[existingIndex] = savedPet;
      return nextPets;
    });
    setSelectedPetId(savedPet.id);
    setEditingPetId(null);
  };

  const selectedPet = pets.find(pet => pet.id === selectedPetId) || pets[0];

  const renderScreen = () => {
    switch (currentScreen) {
      case Screen.WELCOME:
        return <WelcomeScreen onNavigate={navigate} />;
      case Screen.LOGIN:
        return <LoginScreen onNavigate={navigate} onRegisterSuccess={(payload) => { void setSession(payload); }} />;
      case Screen.SIGN_IN:
        return <SignInScreen onNavigate={navigate} onLoginSuccess={(payload) => { void setSession(payload); }} />;
      case Screen.CREATE_PROFILE:
        return (
          <CreateProfileScreen
            onNavigate={navigate}
            editingPetId={editingPetId}
            flow={createProfileFlow}
            authToken={authToken}
            pets={pets}
            onPetSaved={handlePetSaved}
          />
        );
      case Screen.CONNECT_DEVICE:
        return <ConnectDevice onNavigate={navigate} userId={authUser?.id} />;
      case Screen.PET_DETAILED_DASH:
        return <PetDetailedDashboard onNavigate={navigate} selectedPetId={selectedPet?.id} pets={pets} userId={authUser?.id} />;
      case Screen.MANAGE_PETS:
        return <ManagePetsScreen 
                  onNavigate={navigate} 
                  pets={pets}
                  onSelectPet={handlePetSelect} 
                  onEditPet={handleEditPet}
                  onAddPet={handleAddPet}
                  userEmail={authUser?.email}
               />;
      case Screen.BIOMARKER_SCAN:
        return <BiomarkerScan onNavigate={navigate} selectedPetId={selectedPet?.id} pets={pets} userId={authUser?.id} />;
      case Screen.SCAN_RESULTS:
        return <ScanResults onNavigate={navigate} userId={authUser?.id} selectedPetId={selectedPet?.id} />;
      case Screen.WEEKLY_REPORT:
         return <WeeklyReport onNavigate={navigate} selectedPet={selectedPet} userId={authUser?.id} />;
      case Screen.HEALTH_TRENDS:
         return <HealthTrends onNavigate={navigate} selectedPet={selectedPet} userId={authUser?.id} />;
      case Screen.JOURNAL_HISTORY:
         return <JournalHistory onNavigate={navigate} userId={authUser?.id} selectedPet={selectedPet} />;
      case Screen.JOURNAL_ENTRY:
          return <JournalEntry onNavigate={navigate} selectedPetId={selectedPet?.id} pets={pets} userId={authUser?.id} />;
      case Screen.MAP:
         return <MapScreen onNavigate={navigate} />;
      case Screen.SETTINGS:
        return <SettingsScreen onNavigate={navigate} onLogout={handleLogout} userEmail={authUser?.email} />;
      case Screen.NOTIFICATIONS:
        return <NotificationsScreen onNavigate={navigate} userId={authUser?.id} selectedPet={selectedPet} />;
      case Screen.DASHBOARD:
          return <PetDetailedDashboard onNavigate={navigate} selectedPetId={selectedPet?.id} pets={pets} userId={authUser?.id} />;
      default:
        return <WelcomeScreen onNavigate={navigate} />;
    }
  };

  const showBottomNav = [
    Screen.DASHBOARD, 
    Screen.PET_DETAILED_DASH, 
    Screen.JOURNAL_HISTORY, 
    Screen.MAP, 
    Screen.SETTINGS
  ].includes(currentScreen);

  return (
    <div className="w-full h-[100dvh] bg-gray-100 flex justify-center items-center font-sans">
      <div className="w-full max-w-md h-full max-h-[100dvh] bg-background relative shadow-2xl overflow-hidden flex flex-col">
        <div className="flex-1 w-full h-full overflow-hidden relative">
          {isSessionLoading ? (
            <div className="h-full w-full bg-background flex items-center justify-center text-gray-500 font-semibold">
              Restoring session...
            </div>
          ) : isPetsLoading ? (
            <div className="h-full w-full bg-background flex items-center justify-center text-gray-500 font-semibold">
              Loading pets...
            </div>
          ) : (
            renderScreen()
          )}
        </div>
        {showBottomNav && <BottomNav currentScreen={currentScreen} onNavigate={navigate} />}
      </div>
    </div>
  );
};

export default App;
