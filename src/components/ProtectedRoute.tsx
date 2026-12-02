// src/components/ProtectedRoute.tsx
'use client';

import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useNotification } from '@/components/Notification'; // Para notificações
import { LoadingScreen } from './loading/LoadingScreen';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: string[];
}

export default function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { user, loading, role, logout } = useAuth();
  const router = useRouter();
  const { addNotification } = useNotification();

  const handleLogout = async () => {
    await logout();
  };

  useEffect(() => {
    if (!loading) {
      // Se não houver user, o AuthenticatedLayout já redireciona para login.
      // router.push('/');
      // Esta checagem é para casos em que o user está logado mas sem role, ou role inválida.
      if (user && allowedRoles && !allowedRoles.includes(role || '')) {
        addNotification('Você não tem permissão para acessar esta página.', 'error');
        handleLogout();
        // router.push('/dashboard'); // Redireciona para o dashboard se não tiver permissão
      } else if (!user) {
        // Redireciona para login se ProtectedRoute for usado diretamente em uma rota fora do (app)
        // e o usuário não estiver autenticado.
        router.push('/');
      }
    }
  }, [user, loading, role, allowedRoles, router, addNotification]);

  // Renderiza um placeholder enquanto verifica o estado
  if (loading || (user && allowedRoles && !allowedRoles.includes(role || ''))) {
    return (
      <LoadingScreen type="auth" 
        message="Autenticando usuário..." />
    );
  }

  // Se o usuário está autenticado e tem o papel permitido, renderize o conteúdo
  if (user && (!allowedRoles || allowedRoles.includes(role || ''))) {
    return <>{children}</>;
  }

  // Caso contrário, não renderize nada (o useEffect lidará com o redirecionamento)
  return null;
}