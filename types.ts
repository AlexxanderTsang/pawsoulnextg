export enum Screen {
  WELCOME = 'WELCOME',
  LOGIN = 'LOGIN', // This acts as Registration/Sign Up
  SIGN_IN = 'SIGN_IN', // This acts as the actual Login
  MANAGE_PETS = 'MANAGE_PETS',
  CREATE_PROFILE = 'CREATE_PROFILE',
  CONNECT_DEVICE = 'CONNECT_DEVICE',
  DASHBOARD = 'DASHBOARD', // The main pet profile
  PET_DETAILED_DASH = 'PET_DETAILED_DASH', // The "9:41" dashboard
  JOURNAL_ENTRY = 'JOURNAL_ENTRY',
  JOURNAL_HISTORY = 'JOURNAL_HISTORY',
  MAP = 'MAP',
  BIOMARKER_SCAN = 'BIOMARKER_SCAN',
  SCAN_RESULTS = 'SCAN_RESULTS',
  HEALTH_TRENDS = 'HEALTH_TRENDS',
  WEEKLY_REPORT = 'WEEKLY_REPORT',
  NOTIFICATIONS = 'NOTIFICATIONS',
  SETTINGS = 'SETTINGS',
}

export interface Pet {
  id: string;
  name: string;
  breed?: string;
  age?: string;
  weight?: string;
  image?: string;
  gender?: 'Male' | 'Female' | 'Unknown';
  status: 'Healthy' | 'Scan Due' | 'Vax Due';
  type: 'Dog' | 'Cat';
  birthDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  createdAt: string;
  lastLoginAt?: string;
}
