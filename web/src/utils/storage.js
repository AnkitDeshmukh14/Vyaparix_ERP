const STORAGE_KEY = 'vyaparix_live_state_v9';
const STORAGE_VERSION = 9;

export const loadStoredState = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.__version === STORAGE_VERSION) {
      return parsed.data;
    }
    // Version mismatch, ignore outdated schema
    return undefined;
  } catch (err) {
    console.warn('Failed to load state from localStorage:', err);
    return undefined;
  }
};

export const saveStoredState = (state) => {
  try {
    const payload = {
      __version: STORAGE_VERSION,
      updatedAt: new Date().toISOString(),
      data: state,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.warn('Failed to save state to localStorage:', err);
  }
};

export const clearStoredState = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to clear state from localStorage:', err);
  }
};
