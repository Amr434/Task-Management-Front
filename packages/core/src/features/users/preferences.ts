import { create } from 'zustand';
import apiClient from '../../services/apiClient';
import { useAuthStore } from '../auth/store/useAuthStore';

export type TaskView = 'list' | 'board' | 'calendar';

export const TASK_VIEWS: TaskView[] = ['list', 'board', 'calendar'];

interface PreferencesDTO {
  defaultTaskView: TaskView;
}

const getPreferences = () => apiClient.get<never, PreferencesDTO>('/Users/me/preferences');
const savePreferences = (data: PreferencesDTO) => apiClient.put<PreferencesDTO, PreferencesDTO>('/Users/me/preferences', data);

interface PreferencesState {
  // The view projects open in for the signed-in user; null until loaded.
  defaultView: TaskView | null;
  load: () => Promise<TaskView>;
  setDefaultView: (view: TaskView) => Promise<void>;
  reset: () => void;
}

// Saved on the server per user: each person's choice follows them to any
// device and never changes the view for anyone else.
export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  defaultView: null,

  load: async () => {
    const known = get().defaultView;
    if (known) return known;
    try {
      const prefs = await getPreferences();
      const view = TASK_VIEWS.includes(prefs.defaultTaskView) ? prefs.defaultTaskView : 'list';
      set({ defaultView: view });
      return view;
    } catch {
      // An API without preferences (older server) opens projects in List, as before.
      return 'list';
    }
  },

  setDefaultView: async (view) => {
    const previous = get().defaultView;
    set({ defaultView: view });
    try {
      await savePreferences({ defaultTaskView: view });
    } catch (err) {
      set({ defaultView: previous });
      throw err;
    }
  },

  reset: () => set({ defaultView: null }),
}));

// Someone else signing in on this device must not inherit the previous
// person's default view.
useAuthStore.subscribe((state, prev) => {
  if (state.user?.id !== prev.user?.id) usePreferencesStore.getState().reset();
});
