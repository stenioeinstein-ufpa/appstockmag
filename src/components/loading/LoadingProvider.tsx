import React, { createContext, useContext, ReactNode } from 'react';
import { useLoading, LoadingState } from '../hooks/useLoading';
import { LoadingScreen } from './LoadingScreen';

interface LoadingContextType {
  isLoading: boolean;
  type: LoadingState['type'];
  message?: string;
  progress?: number;
  startLoading: (type?: LoadingState['type'], message?: string, progress?: number) => void;
  updateLoading: (updates: Partial<Omit<LoadingState, 'isLoading'>>) => void;
  stopLoading: () => void;
  startOperation: (message?: string) => void;
  startDataLoading: (message?: string) => void;
  startAuth: (message?: string) => void;
  withLoading: <T>(
    asyncFn: () => Promise<T>,
    type?: LoadingState['type'],
    message?: string
  ) => Promise<T>;
}

const LoadingContext = createContext<LoadingContextType | null>(null);

interface LoadingProviderProps {
  children: ReactNode;
  showFullScreen?: boolean;
}

export function LoadingProvider({ children, showFullScreen = true }: LoadingProviderProps) {
  const loading = useLoading();

  const contextValue: LoadingContextType = {
    ...loading
  };

  return (
    <LoadingContext.Provider value={contextValue}>
      {children}
      {loading.isLoading && showFullScreen && (
        <LoadingScreen
          type={loading.type}
          message={loading.message}
          progress={loading.progress}
          showProgress={loading.progress !== undefined}
        />
      )}
    </LoadingContext.Provider>
  );
}

export function useLoadingContext(): LoadingContextType {
  const context = useContext(LoadingContext);
  if (!context) {
    throw new Error('useLoadingContext must be used within a LoadingProvider');
  }
  return context;
}

// Hook de conveniência para operações comuns
export function useAsyncOperation() {
  const { withLoading } = useLoadingContext();

  const executeOperation = async <T,>(
    operation: () => Promise<T>,
    message: string = 'Processando...'
  ): Promise<T> => {
    return withLoading(operation, 'operation', message);
  };

  const saveData = async <T,>(
    operation: () => Promise<T>,
    message: string = 'Salvando dados...'
  ): Promise<T> => {
    return withLoading(operation, 'data', message);
  };

  const loadData = async <T,>(
    operation: () => Promise<T>,
    message: string = 'Carregando dados...'
  ): Promise<T> => {
    return withLoading(operation, 'data', message);
  };

  return {
    executeOperation,
    saveData,
    loadData
  };
}