import { create } from 'zustand';

interface UiState {
  sidebarCollapsed: boolean;
  theme: 'dark' | 'light';
  activeCategory: string;
  searchQuery: string;
  isBleModalOpen: boolean;
  isHttpTcpModalOpen: boolean;
  isCredentialsModalOpen: boolean;
  isRegisterDeviceModalOpen: boolean;
  isAuthModalOpen: boolean;
  isTelemetryDrawerOpen: boolean;
  selectedDeviceIdForDrawer: string | null;

  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setTheme: (theme: 'dark' | 'light') => void;
  setActiveCategory: (cat: string) => void;
  setSearchQuery: (query: string) => void;
  setBleModalOpen: (open: boolean) => void;
  setHttpTcpModalOpen: (open: boolean) => void;
  setCredentialsModalOpen: (open: boolean) => void;
  setRegisterDeviceModalOpen: (open: boolean) => void;
  setAuthModalOpen: (open: boolean) => void;
  openTelemetryDrawer: (deviceId: string) => void;
  closeTelemetryDrawer: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  sidebarCollapsed: false,
  theme: 'dark',
  activeCategory: 'all',
  searchQuery: '',
  isBleModalOpen: false,
  isHttpTcpModalOpen: false,
  isCredentialsModalOpen: false,
  isRegisterDeviceModalOpen: false,
  isAuthModalOpen: false,
  isTelemetryDrawerOpen: false,
  selectedDeviceIdForDrawer: null,

  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setTheme: (theme) => set({ theme }),
  setActiveCategory: (activeCategory) => set({ activeCategory }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setBleModalOpen: (isBleModalOpen) => set({ isBleModalOpen }),
  setHttpTcpModalOpen: (isHttpTcpModalOpen) => set({ isHttpTcpModalOpen }),
  setCredentialsModalOpen: (isCredentialsModalOpen) => set({ isCredentialsModalOpen }),
  setRegisterDeviceModalOpen: (isRegisterDeviceModalOpen) => set({ isRegisterDeviceModalOpen }),
  setAuthModalOpen: (isAuthModalOpen) => set({ isAuthModalOpen }),
  openTelemetryDrawer: (deviceId) => set({ isTelemetryDrawerOpen: true, selectedDeviceIdForDrawer: deviceId }),
  closeTelemetryDrawer: () => set({ isTelemetryDrawerOpen: false, selectedDeviceIdForDrawer: null })
}));

