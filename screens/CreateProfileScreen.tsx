import React, { useState, useRef, useEffect } from 'react';
import { Screen, Pet } from '../types';
import { Icon } from '../components/Icon';
import { createPet, updatePet } from '../lib/api';

interface Props {
  onNavigate: (screen: Screen) => void;
  editingPetId?: string | null;
  flow?: 'onboarding' | 'manage_pets';
  authToken: string | null;
  pets: Pet[];
  onPetSaved: (pet: Pet) => void;
}

// Inline Vivid Icons - Distinct & Recognizable
const DogIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} xmlns="http://www.w3.org/2000/svg">
    <path d="M4.1,10.5c-0.2,2.3,0.5,4.6,2,6.4C7.7,19.1,9.7,21,12,21c2.3,0,4.3-1.9,5.9-4.1c1.5-1.8,2.2-4.1,2-6.4 c1.3-1.3,2.1-3.1,2-5L21,2.5l-4,2c-1.4-0.9-3.1-1.4-4.9-1.5h-0.2c-1.8,0.1-3.5,0.6-4.9,1.5l-4-2L2,5.5C1.9,7.4,2.8,9.2,4.1,10.5z M8.5,10C9.3,10,10,10.7,10,11.5S9.3,13,8.5,13S7,12.3,7,11.5S7.7,10,8.5,10z M12,17c-1.1,0-2.1-0.4-2.8-1c0.8-0.6,1.8-0.9,2.8-0.9 s2,0.3,2.8,0.9C14.1,16.6,13.1,17,12,17z M15.5,13c-0.8,0-1.5-0.7-1.5-1.5S14.7,10,15.5,10s1.5,0.7,1.5,1.5S16.3,13,15.5,13z" />
  </svg>
);

const CatIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} xmlns="http://www.w3.org/2000/svg">
    <path d="M21.5,8.5L20,3l-4,1.2C14.8,3.4,13.4,3,12,3S9.2,3.4,8,4.2L4,3l-1.5,5.5C1.6,10.6,2.4,13.6,4.3,15.6 c-0.1,0.5-0.2,0.9-0.2,1.4c0,2.8,3.6,5,8,5s8-2.2,8-5c0-0.5-0.1-1-0.2-1.4C21.6,13.6,22.4,10.6,21.5,8.5z M9,11 c-1.1,0-2-0.9-2-2s0.9-2,2-2s2,0.9,2,2S10.1,11,9,11z M15,11c-1.1,0-2-0.9-2-2s0.9-2,2-2s2,0.9,2,2S16.1,11,15,11z"/>
  </svg>
);

export const CreateProfileScreen: React.FC<Props> = ({
  onNavigate,
  editingPetId,
  flow = 'onboarding',
  authToken,
  pets,
  onPetSaved
}) => {
  const maxImageSizeBytes = 6 * 1024 * 1024;
  const isEditing = !!editingPetId;
  const isManagePetsFlow = flow === 'manage_pets';
  const existingPet = isEditing ? pets.find(p => p.id === editingPetId) : null;

  const [petType, setPetType] = useState<'Dog' | 'Cat'>('Dog');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  
  // Form Fields
  const [name, setName] = useState('');
  const [breed, setBreed] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Unknown'>('Unknown');
  const [age, setAge] = useState('');
  const [weight, setWeight] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (existingPet) {
      setPetType(existingPet.type);
      setName(existingPet.name);
      setBreed(existingPet.breed);
      setGender(existingPet.gender || 'Unknown');
      // Clean up string formatted data for inputs
      setAge(existingPet.age?.replace(/\D/g, '') || '');
      setWeight(existingPet.weight?.replace('kg', '') || '');
      setImagePreview(existingPet.image || null);
    }
  }, [existingPet]);

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        setSubmitError('Please upload an image file.');
        event.target.value = '';
        return;
      }

      if (file.size > maxImageSizeBytes) {
        setSubmitError('Image is too large. Please choose one smaller than 6MB.');
        event.target.value = '';
        return;
      }

      setSubmitError('');
      
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!authToken) {
      setSubmitError('Session expired. Please sign in again.');
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      setSubmitError('Pet name is required.');
      return;
    }

    setIsSubmitting(true);
    const payload = {
      name: trimmedName,
      breed,
      gender,
      type: petType,
      age,
      image: imagePreview || undefined
    } as const;

    const savePromise = isEditing && existingPet
      ? updatePet(authToken, existingPet.id, payload)
      : createPet(authToken, payload);

    savePromise
      .then((savedPet) => {
        onPetSaved(savedPet);
        if (isEditing || isManagePetsFlow) {
          onNavigate(Screen.MANAGE_PETS);
          return;
        }
        onNavigate(Screen.CONNECT_DEVICE);
      })
      .catch((error) => {
        setSubmitError(error instanceof Error ? error.message : 'Failed to save pet profile');
      })
      .finally(() => {
        setIsSubmitting(false);
      });
  };

  const handleBack = () => {
    if (isEditing || isManagePetsFlow) {
      onNavigate(Screen.MANAGE_PETS);
    } else {
      onNavigate(Screen.LOGIN);
    }
  };

  return (
    <div className="h-full w-full bg-white flex flex-col px-6 pt-12 pb-6 overflow-y-auto no-scrollbar">
      <header className="flex items-center justify-between mb-6">
        <button 
          onClick={handleBack}
          className="w-12 h-12 -ml-3 rounded-full flex items-center justify-center hover:bg-gray-50 active:bg-gray-100 transition-colors"
          aria-label="Go back"
        >
          <Icon name="arrow_back" className="text-gray-900" />
        </button>
        <div className="text-right">
          <span className="text-sm text-gray-500 font-medium">
            {isEditing ? 'Edit Profile' : isManagePetsFlow ? 'Add New Pet' : 'Step 2 of 3'}
          </span>
        </div>
      </header>

      <h1 className="text-3xl font-extrabold text-gray-900 mb-2">
        {isEditing ? 'Edit Pet' : isManagePetsFlow ? 'Add New Pet' : 'My Pet'}
      </h1>
      <p className="text-gray-500 text-base mb-8">
        {isEditing
          ? 'Update your pet\'s details below.'
          : isManagePetsFlow
            ? 'Create a new pet profile for your account.'
            : 'Tell us about your furry friend.'}
      </p>

      {/* Photo Upload */}
      <div className="flex justify-center mb-8">
        <input 
          type="file" 
          ref={fileInputRef} 
          className="hidden" 
          accept="image/*"
          onChange={handleImageUpload}
        />
        <div 
          onClick={triggerFileInput}
          className="relative group cursor-pointer active:scale-95 transition-transform"
        >
          <div className="w-32 h-32 rounded-full bg-gray-100 border-4 border-white shadow-lg flex items-center justify-center overflow-hidden relative">
            {imagePreview ? (
              <img src={imagePreview} alt="Pet Preview" className="w-full h-full object-cover" />
            ) : (
              <Icon name="add_a_photo" className="text-gray-400 text-3xl group-hover:scale-110 transition-transform" />
            )}
          </div>
          <div className="absolute bottom-0 right-0 w-10 h-10 bg-primary rounded-full border-4 border-white flex items-center justify-center text-white shadow-sm">
            <Icon name="edit" size={18} />
          </div>
        </div>
      </div>

      <form className="flex flex-col gap-5 flex-1" onSubmit={handleSubmit}>
        
        {/* Pet Type Toggle */}
        <div className="bg-gray-50 p-1.5 rounded-2xl flex relative">
          <div 
             className={`absolute top-1.5 bottom-1.5 w-[calc(50%-6px)] bg-white rounded-xl shadow-sm transition-all duration-300 ease-spring ${petType === 'Dog' ? 'left-1.5' : 'left-[calc(50%+3px)]'}`}
          ></div>
          <button 
            type="button"
            onClick={() => setPetType('Dog')}
            className={`flex-1 relative z-10 flex items-center justify-center gap-2 h-12 rounded-xl font-bold text-sm transition-colors ${petType === 'Dog' ? 'text-gray-900' : 'text-gray-400'}`}
          >
            <DogIcon className={`w-7 h-7 -mt-1 ${petType === 'Dog' ? 'text-primary' : 'text-gray-400'}`} />
            Dog
          </button>
          <button 
            type="button"
            onClick={() => setPetType('Cat')}
            className={`flex-1 relative z-10 flex items-center justify-center gap-2 h-12 rounded-xl font-bold text-sm transition-colors ${petType === 'Cat' ? 'text-gray-900' : 'text-gray-400'}`}
          >
            <CatIcon className={`w-6 h-6 -mt-1 ${petType === 'Cat' ? 'text-primary' : 'text-gray-400'}`} />
            Cat
          </button>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-gray-700 uppercase tracking-wide ml-1">Name</label>
          <input 
            type="text" 
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Luna"
            className="w-full h-14 bg-gray-50 rounded-2xl px-5 text-base text-gray-900 font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all placeholder:text-gray-400"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-gray-700 uppercase tracking-wide ml-1">Breed</label>
          <div className="relative">
            <input 
              type="text" 
              value={breed}
              onChange={(e) => setBreed(e.target.value)}
              placeholder="Select Breed"
              className="w-full h-14 bg-gray-50 rounded-2xl px-5 text-base text-gray-900 font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all placeholder:text-gray-400"
            />
            <Icon name="expand_more" className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" />
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold text-gray-700 uppercase tracking-wide ml-1">Gender</label>
          <div className="bg-gray-50 p-1.5 rounded-2xl grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => setGender('Male')}
              className={`h-12 rounded-xl font-bold text-sm transition-colors ${
                gender === 'Male' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400'
              }`}
            >
              Male
            </button>
            <button
              type="button"
              onClick={() => setGender('Female')}
              className={`h-12 rounded-xl font-bold text-sm transition-colors ${
                gender === 'Female' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400'
              }`}
            >
              Female
            </button>
            <button
              type="button"
              onClick={() => setGender('Unknown')}
              className={`h-12 rounded-xl font-bold text-sm transition-colors ${
                gender === 'Unknown' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400'
              }`}
            >
              Unknown
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-700 uppercase tracking-wide ml-1">Age (Years)</label>
            <input 
              type="number" 
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="3"
              className="w-full h-14 bg-gray-50 rounded-2xl px-5 text-base text-gray-900 font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all placeholder:text-gray-400"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-700 uppercase tracking-wide ml-1">Weight (kg)</label>
            <input 
              type="number" 
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="24.5"
              className="w-full h-14 bg-gray-50 rounded-2xl px-5 text-base text-gray-900 font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all placeholder:text-gray-400"
            />
          </div>
        </div>

        {/* Other Info Section (Medical History) */}
        <div className="pt-2 space-y-4">
          <h3 className="text-lg font-bold text-gray-900">Medical History</h3>
          
          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-700 uppercase tracking-wide ml-1">Vaccines Record</label>
            <textarea 
              placeholder="List recent vaccinations and dates..."
              className="w-full h-24 bg-gray-50 rounded-2xl px-5 py-4 text-base text-gray-900 font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all placeholder:text-gray-400 resize-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-700 uppercase tracking-wide ml-1">Pregnancy History Record</label>
             <textarea 
              placeholder="Details about past pregnancies or spay status..."
              className="w-full h-24 bg-gray-50 rounded-2xl px-5 py-4 text-base text-gray-900 font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all placeholder:text-gray-400 resize-none"
            />
          </div>
        </div>

        <button 
          type="submit"
          disabled={isSubmitting}
          className="mt-6 w-full h-14 bg-primary text-white text-lg font-bold rounded-2xl shadow-lg shadow-primary/30 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group hover:bg-primary-dark disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : isManagePetsFlow ? 'Add Pet' : 'Continue'}
          <Icon name="arrow_forward" className="group-hover:translate-x-1 transition-transform" />
        </button>
        {submitError && <p className="text-red-500 text-xs font-semibold text-center">{submitError}</p>}
      </form>
    </div>
  );
};
