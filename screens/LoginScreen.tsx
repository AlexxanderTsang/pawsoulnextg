import React, { useState } from 'react';
import { Screen } from '../types';
import { Icon } from '../components/Icon';
import { registerUser } from '../lib/api';
import type { AuthUser } from '../types';

interface Props {
  onNavigate: (screen: Screen) => void;
  onRegisterSuccess: (payload: { token: string; user: AuthUser }) => void;
}

export const LoginScreen: React.FC<Props> = ({ onNavigate, onRegisterSuccess }) => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: ''
  });
  const [errors, setErrors] = useState({
    name: '',
    email: '',
    password: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const validate = () => {
    let isValid = true;
    const newErrors = { name: '', email: '', password: '' };

    // Name Validation
    if (formData.name.trim().length < 3) {
      newErrors.name = 'Name must be at least 3 characters';
      isValid = false;
    }

    // Email Validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
      isValid = false;
    }

    // Password Validation
    if (formData.password.length < 12) {
      newErrors.password = 'Password must be at least 12 characters';
      isValid = false;
    } else if (!/[A-Z]/.test(formData.password)) {
      newErrors.password = 'Password needs an uppercase letter';
      isValid = false;
    } else if (!/[a-z]/.test(formData.password)) {
      newErrors.password = 'Password needs a lowercase letter';
      isValid = false;
    } else if (!/[0-9]/.test(formData.password)) {
      newErrors.password = 'Password needs a number';
      isValid = false;
    } else if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(formData.password)) {
      newErrors.password = 'Password needs a special character';
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!validate()) {
      return;
    }

    try {
      setIsSubmitting(true);
      const result = await registerUser(formData.email, formData.password);
      onRegisterSuccess({ token: result.token, user: result.user });
      onNavigate(Screen.CREATE_PROFILE);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Registration failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear error when user types
    if (errors[field as keyof typeof errors]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  return (
    <div className="h-full w-full bg-white flex flex-col px-6 pt-12 pb-6">
      <header className="flex items-center justify-between mb-8">
        <button 
          onClick={() => onNavigate(Screen.WELCOME)}
          className="w-12 h-12 -ml-3 rounded-full flex items-center justify-center hover:bg-gray-50 active:bg-gray-100 transition-colors"
          aria-label="Go back"
        >
          <Icon name="arrow_back" className="text-gray-900" />
        </button>
        <div className="text-right">
          <span className="text-sm text-gray-500 font-medium">Step 1 of 3</span>
        </div>
      </header>

      <div className="flex-1 flex flex-col overflow-y-auto no-scrollbar pb-4">
        <h1 className="text-3xl font-extrabold text-gray-900 mb-2">Create Account</h1>
        <p className="text-gray-500 text-base mb-8">Start your journey to better pet health.</p>

        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-700 uppercase tracking-wide ml-1">Full Name</label>
            <div className="relative">
              <input 
                type="text" 
                name="name"
                autoComplete="name"
                value={formData.name}
                onChange={(e) => handleChange('name', e.target.value)}
                placeholder="Jane Doe"
                className={`w-full h-14 bg-gray-50 rounded-2xl px-12 text-base text-gray-900 font-medium focus:outline-none focus:ring-2 transition-all placeholder:text-gray-400 ${errors.name ? 'ring-2 ring-red-500 bg-red-50' : 'focus:ring-primary/50'}`}
              />
              <Icon name="person" className={`absolute left-4 top-1/2 -translate-y-1/2 ${errors.name ? 'text-red-500' : 'text-gray-400'}`} />
            </div>
            {errors.name && <p className="text-red-500 text-xs font-semibold ml-1">{errors.name}</p>}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-700 uppercase tracking-wide ml-1">Email</label>
            <div className="relative">
              <input 
                type="email" 
                name="email"
                autoComplete="email"
                value={formData.email}
                onChange={(e) => handleChange('email', e.target.value)}
                placeholder="jane@example.com"
                className={`w-full h-14 bg-gray-50 rounded-2xl px-12 text-base text-gray-900 font-medium focus:outline-none focus:ring-2 transition-all placeholder:text-gray-400 ${errors.email ? 'ring-2 ring-red-500 bg-red-50' : 'focus:ring-primary/50'}`}
              />
              <Icon name="mail" className={`absolute left-4 top-1/2 -translate-y-1/2 ${errors.email ? 'text-red-500' : 'text-gray-400'}`} />
            </div>
            {errors.email && <p className="text-red-500 text-xs font-semibold ml-1">{errors.email}</p>}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-700 uppercase tracking-wide ml-1">Password</label>
            <div className="relative">
              <input 
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete="new-password"
                value={formData.password}
                onChange={(e) => handleChange('password', e.target.value)}
                placeholder="••••••••"
                className={`w-full h-14 bg-gray-50 rounded-2xl px-12 text-base text-gray-900 font-medium focus:outline-none focus:ring-2 transition-all placeholder:text-gray-400 ${errors.password ? 'ring-2 ring-red-500 bg-red-50' : 'focus:ring-primary/50'}`}
              />
              <Icon name="lock" className={`absolute left-4 top-1/2 -translate-y-1/2 ${errors.password ? 'text-red-500' : 'text-gray-400'}`} />
              <button 
                type="button" 
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-0 top-0 bottom-0 px-4 flex items-center justify-center text-gray-400 hover:text-gray-600 active:text-gray-800"
              >
                <Icon name={showPassword ? "visibility" : "visibility_off"} size={20} />
              </button>
            </div>
            {errors.password && <p className="text-red-500 text-xs font-semibold ml-1">{errors.password}</p>}
          </div>

          <button 
            type="submit"
            disabled={isSubmitting}
            className="mt-4 w-full h-14 bg-primary text-white text-lg font-bold rounded-2xl shadow-lg shadow-primary/30 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group hover:bg-primary-dark"
          >
            {isSubmitting ? 'Creating Account...' : 'Sign Up'}
            {!isSubmitting && <Icon name="arrow_forward" className="group-hover:translate-x-1 transition-transform" />}
          </button>
          {submitError && <p className="text-red-500 text-xs font-semibold text-center">{submitError}</p>}
        </form>

        <div className="mt-8 flex flex-col items-center gap-4">
          <div className="flex items-center w-full gap-4">
            <div className="h-[1px] bg-gray-200 flex-1"></div>
            <span className="text-gray-400 text-xs font-bold uppercase">Or continue with</span>
            <div className="h-[1px] bg-gray-200 flex-1"></div>
          </div>

          <div className="flex gap-4 w-full justify-between">
            <button className="flex-1 h-14 rounded-2xl border border-gray-200 flex items-center justify-center hover:bg-gray-50 active:bg-gray-100 transition-colors shadow-sm">
              <img src="https://www.svgrepo.com/show/475656/google-color.svg" alt="Google" className="w-6 h-6" />
            </button>
            <button className="flex-1 h-14 rounded-2xl border border-gray-200 flex items-center justify-center hover:bg-gray-50 active:bg-gray-100 transition-colors shadow-sm">
              <img src="https://www.svgrepo.com/show/445136/apple.svg" alt="Apple" className="w-6 h-6" />
            </button>
            <button className="flex-1 h-14 rounded-2xl border border-gray-200 flex items-center justify-center hover:bg-gray-50 active:bg-gray-100 transition-colors shadow-sm">
              <img src="https://www.svgrepo.com/show/475647/facebook-color.svg" alt="Facebook" className="w-6 h-6" />
            </button>
            <button className="flex-1 h-14 rounded-2xl border border-gray-200 flex items-center justify-center hover:bg-gray-50 active:bg-gray-100 transition-colors shadow-sm">
               <img src="https://www.svgrepo.com/show/354516/wechat.svg" alt="WeChat" className="w-6 h-6" />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-auto text-center pt-2">
        <p className="text-gray-500 font-medium text-sm">
          Already have an account? <button onClick={() => onNavigate(Screen.SIGN_IN)} className="text-primary font-bold hover:underline p-2">Log in</button>
        </p>
      </div>
    </div>
  );
};
