import { useState, useCallback, useMemo } from 'react';

export interface SavedGatewayProfile {
  id: string;
  name: string;
  baseUrl: string;
  modelId: string;
  apiKey: string;
  isActive: boolean;
}

export const GATEWAY_PROFILES_STORAGE_KEY = 'ofinance_gateway_profiles_v1';

export const DEFAULT_GATEWAY_PROFILE: Omit<SavedGatewayProfile, 'id' | 'isActive'> = {
  name: '主力网关',
  baseUrl: 'https://railways.astana.qzz.io/v1',
  modelId: 'auto',
  apiKey: '',
};

export function getGatewayAuthHeaders(includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  try {
    const desktopToken =
      typeof window !== 'undefined'
        ? (window as { ofinanceDesktop?: { getApiToken?: () => string | null } }).ofinanceDesktop?.getApiToken?.()
        : null;
    const storedToken =
      typeof window !== 'undefined' && window.localStorage
        ? window.localStorage.getItem('ofinance_api_token')
        : null;
    const token = desktopToken || storedToken;
    if (token) headers['Authorization'] = `Bearer ${token}`;
  } catch {
    // ignore storage errors
  }
  return headers;
}

function readStoredProfiles(): SavedGatewayProfile[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(GATEWAY_PROFILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useGatewayProfiles() {
  const [profiles, setProfiles] = useState<SavedGatewayProfile[]>(() => readStoredProfiles());

  const persistProfiles = useCallback((next: SavedGatewayProfile[]) => {
    setProfiles(next);
    try {
      window.localStorage.setItem(GATEWAY_PROFILES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const activeProfile = useMemo<SavedGatewayProfile | null>(() => {
    return profiles.find((p) => p.isActive) || profiles[0] || null;
  }, [profiles]);

  const effectiveGateway = useMemo(
    () => ({
      name: activeProfile?.name || DEFAULT_GATEWAY_PROFILE.name,
      baseUrl: activeProfile?.baseUrl || DEFAULT_GATEWAY_PROFILE.baseUrl,
      modelId: activeProfile?.modelId || DEFAULT_GATEWAY_PROFILE.modelId,
      apiKey: activeProfile?.apiKey || DEFAULT_GATEWAY_PROFILE.apiKey,
    }),
    [activeProfile]
  );

  const upsertAndActivate = useCallback(
    (input: { id?: string | null; name: string; baseUrl: string; modelId: string; apiKey: string }) => {
      const id = input.id || 'gw-' + Date.now();
      const item: SavedGatewayProfile = {
        id,
        name: input.name.trim() || '网关',
        baseUrl: input.baseUrl.trim(),
        modelId: input.modelId.trim() || 'auto',
        apiKey: input.apiKey.trim(),
        isActive: true,
      };
      const next = profiles.some((x) => x.id === id)
        ? profiles.map((x) => (x.id === id ? item : { ...x, isActive: false }))
        : [...profiles.map((x) => ({ ...x, isActive: false })), item];
      persistProfiles(next);
      return item;
    },
    [profiles, persistProfiles]
  );

  const activateProfile = useCallback(
    (id: string) => {
      const target = profiles.find((x) => x.id === id) || null;
      if (!target) return null;
      persistProfiles(profiles.map((x) => ({ ...x, isActive: x.id === id })));
      return target;
    },
    [profiles, persistProfiles]
  );

  const deleteProfile = useCallback(
    (id: string) => {
      persistProfiles(profiles.filter((x) => x.id !== id));
    },
    [profiles, persistProfiles]
  );

  return {
    profiles,
    activeProfile,
    effectiveGateway,
    upsertAndActivate,
    activateProfile,
    deleteProfile,
  };
}
