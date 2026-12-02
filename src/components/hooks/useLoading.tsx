import { useState, useCallback } from 'react';

export interface LoadingState {
  isLoading: boolean;
  type: 'initial' | 'operation' | 'auth' | 'data';
  message?: string;
  progress?: number;
}

export function useLoading(initialState: Partial<LoadingState> = {}) {
  const [loadingState, setLoadingState] = useState<LoadingState>({
    isLoading: false,
    type: 'operation',
    ...initialState
  });

  const startLoading = useCallback((
    type: LoadingState['type'] = 'operation', 
    message?: string,
    progress?: number
  ) => {
    setLoadingState({
      isLoading: true,
      type,
      message,
      progress
    });
  }, []);

  const updateLoading = useCallback((updates: Partial<Omit<LoadingState, 'isLoading'>>) => {
    setLoadingState(current => ({
      ...current,
      ...updates
    }));
  }, []);

  const stopLoading = useCallback(() => {
    setLoadingState(current => ({
      ...current,
      isLoading: false
    }));
  }, []);

  // Funções de conveniência para diferentes tipos de loading
  const startOperation = useCallback((message?: string) => {
    startLoading('operation', message);
  }, [startLoading]);

  const startDataLoading = useCallback((message?: string) => {
    startLoading('data', message);
  }, [startLoading]);

  const startAuth = useCallback((message?: string) => {
    startLoading('auth', message);
  }, [startLoading]);

  // Helper para operações assíncronas com loading automático
  const withLoading = useCallback(async <T,>(
    asyncFn: () => Promise<T>,
    type: LoadingState['type'] = 'operation',
    message?: string
  ): Promise<T> => {
    startLoading(type, message);
    try {
      const result = await asyncFn();
      return result;
    } finally {
      stopLoading();
    }
  }, [startLoading, stopLoading]);

  return {
    ...loadingState,
    startLoading,
    updateLoading,
    stopLoading,
    startOperation,
    startDataLoading,
    startAuth,
    withLoading
  };
}