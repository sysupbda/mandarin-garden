import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MMKV } from 'react-native-mmkv';

const storage = new MMKV();

export interface Invitation {
  code: string;
  valid: boolean;
  studentName: string;
  observerRole: string;
  permissions: string[];
  expiresAt: string;
}

interface AuthState {
  invitation: Invitation | null;
  isLoading: boolean;
  error: string | null;
  
  setInvitation: (invitation: Invitation) => void;
  clearInvitation: () => void;
  loadInvitation: () => Promise<void>;
  saveInvitation: (invitation: Invitation) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  invitation: null,
  isLoading: false,
  error: null,

  setInvitation: (invitation) => {
    set({ invitation, error: null });
    get().saveInvitation(invitation);
  },

  clearInvitation: () => {
    storage.delete('invitation');
    set({ invitation: null });
  },

  loadInvitation: async () => {
    set({ isLoading: true });
    try {
      const invitationStr = storage.getString('invitation');
      if (invitationStr) {
        const invitation = JSON.parse(invitationStr);
        // Check if invitation is still valid
        const expiresAt = new Date(invitation.expiresAt);
        if (expiresAt > new Date()) {
          set({ invitation, isLoading: false });
        } else {
          // Invitation expired
          storage.delete('invitation');
          set({ invitation: null, isLoading: false });
        }
      } else {
        set({ isLoading: false });
      }
    } catch (error) {
      console.error('Failed to load invitation:', error);
      set({ error: 'Failed to load saved invitation', isLoading: false });
    }
  },

  saveInvitation: async (invitation) => {
    try {
      storage.set('invitation', JSON.stringify(invitation));
    } catch (error) {
      console.error('Failed to save invitation:', error);
    }
  },
}));