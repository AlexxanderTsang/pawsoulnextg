import { AuthUser, Pet } from '../types';

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: string;
}

interface AuthPayload {
  token: string;
  user: AuthUser;
  expiresIn: string;
}

interface ApiPet {
  id: string;
  userId: string;
  name: string;
  breed: string | null;
  birthDate: string | null;
  gender: 'male' | 'female' | 'unknown' | null;
  type: 'dog' | 'cat';
  profileImage: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface PetUpsertInput {
  name: string;
  breed?: string;
  gender?: 'Male' | 'Female' | 'Unknown';
  type: 'Dog' | 'Cat';
  age?: string;
  image?: string;
}

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:3001';

function buildUrl(path: string): string {
  const normalizedBase = API_BASE_URL.endsWith('/') ? API_BASE_URL.slice(0, -1) : API_BASE_URL;
  let normalizedPath = path.startsWith('/') ? path : `/${path}`;

  // Avoid duplicated `/api` when base URL is `/api` and endpoint paths also include `/api/...`.
  if (normalizedBase.endsWith('/api') && normalizedPath.startsWith('/api/')) {
    normalizedPath = normalizedPath.replace('/api/', '/');
  }

  return `${normalizedBase}${normalizedPath}`;
}

async function postJson<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  return requestJson<T>(path, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

function getAuthHeaders(token?: string): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function requestJson<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(buildUrl(path), {
    ...init,
    headers: {
      ...getAuthHeaders(token),
      ...(init.headers || {})
    }
  });

  const responseText = await response.text();
  let json: ApiEnvelope<T> | null = null;

  if (responseText.length > 0) {
    try {
      json = JSON.parse(responseText) as ApiEnvelope<T>;
    } catch {
      json = null;
    }
  }

  if (!response.ok) {
    if (json?.error) {
      throw new Error(json.error);
    }
    if (response.status === 413) {
      throw new Error('Uploaded image is too large. Please use a smaller image and try again.');
    }
    throw new Error(`Request failed (${response.status})`);
  }

  if (!json || !json.success || json.data === undefined) {
    throw new Error(json?.error || 'Unexpected server response');
  }

  return json.data;
}

export async function registerUser(email: string, password: string): Promise<AuthPayload> {
  return postJson<AuthPayload>('/api/auth/register', {
    email,
    password,
    confirmPassword: password
  });
}

export async function loginUser(email: string, password: string): Promise<AuthPayload> {
  return postJson<AuthPayload>('/api/auth/login', {
    email,
    password
  });
}

export async function verifySession(token: string): Promise<AuthUser> {
  const data = await requestJson<{ valid: boolean; user: AuthUser }>(
    '/api/auth/verify',
    {
      method: 'POST',
      body: JSON.stringify({ token })
    }
  );

  if (!data.valid) {
    throw new Error('Session verification failed');
  }

  return data.user;
}

function petStatusFromApiPet(pet: ApiPet): Pet['status'] {
  // Status rules can later be replaced with backend-computed health states.
  if (pet.breed?.toLowerCase().includes('senior')) {
    return 'Scan Due';
  }
  return 'Healthy';
}

function ageFromBirthDate(birthDate: string | null): string | undefined {
  if (!birthDate) {
    return undefined;
  }

  const birth = new Date(birthDate);
  if (Number.isNaN(birth.getTime())) {
    return undefined;
  }

  const now = new Date();
  let years = now.getFullYear() - birth.getFullYear();
  const monthDiff = now.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) {
    years -= 1;
  }

  return years > 0 ? `${years} Years Old` : 'Less than 1 Year';
}

function approximateBirthDateFromAge(age?: string): string | undefined {
  if (!age) {
    return undefined;
  }

  const years = Number(age);
  if (!Number.isFinite(years) || years < 0) {
    return undefined;
  }

  const today = new Date();
  const birthDate = new Date(today.getFullYear() - Math.floor(years), today.getMonth(), today.getDate());
  return birthDate.toISOString();
}

function mapApiGenderToUi(gender: ApiPet['gender']): Pet['gender'] | undefined {
  if (!gender) {
    return undefined;
  }
  if (gender === 'male') return 'Male';
  if (gender === 'female') return 'Female';
  return 'Unknown';
}

function mapUiGenderToApi(gender?: PetUpsertInput['gender']): ApiPet['gender'] {
  if (!gender) {
    return null;
  }
  return gender.toLowerCase() as ApiPet['gender'];
}

function mapApiPetToUi(pet: ApiPet): Pet {
  return {
    id: pet.id,
    name: pet.name,
    breed: pet.breed || undefined,
    age: ageFromBirthDate(pet.birthDate),
    image: pet.profileImage || undefined,
    gender: mapApiGenderToUi(pet.gender),
    status: petStatusFromApiPet(pet),
    type: pet.type === 'dog' ? 'Dog' : 'Cat',
    birthDate: pet.birthDate || undefined,
    createdAt: pet.createdAt,
    updatedAt: pet.updatedAt || undefined
  };
}

function mapUiInputToApi(input: PetUpsertInput): Record<string, unknown> {
  return {
    name: input.name.trim(),
    breed: input.breed?.trim() || null,
    gender: mapUiGenderToApi(input.gender),
    type: input.type.toLowerCase(),
    birthDate: approximateBirthDateFromAge(input.age),
    profileImage: input.image || null
  };
}

export async function fetchPets(token: string): Promise<Pet[]> {
  const pets = await requestJson<ApiPet[]>('/api/pets', { method: 'GET' }, token);
  return pets.map(mapApiPetToUi);
}

export async function createPet(token: string, input: PetUpsertInput): Promise<Pet> {
  const created = await requestJson<ApiPet>(
    '/api/pets',
    {
      method: 'POST',
      body: JSON.stringify(mapUiInputToApi(input))
    },
    token
  );
  return mapApiPetToUi(created);
}

export async function updatePet(token: string, petId: string, input: PetUpsertInput): Promise<Pet> {
  const updated = await requestJson<ApiPet>(
    `/api/pets/${petId}`,
    {
      method: 'PUT',
      body: JSON.stringify(mapUiInputToApi(input))
    },
    token
  );
  return mapApiPetToUi(updated);
}
