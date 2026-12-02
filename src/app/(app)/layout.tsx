'use client'; 

import React from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect } from 'react';
import Header from '@/components/Header';
import { LoadingScreen } from '@/components/loading/LoadingScreen';

export default function AuthenticatedLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    const { user, loading } = useAuth();
    const router = useRouter();
    const pathname = usePathname();

    useEffect(() => {
        // Redireciona para login se o usuário não estiver autenticado e não estiver em uma rota pública
        // Esta verificação é redundante se você usa ProtectedRoute, mas garante que o layout não apareça sem auth.
        if (!loading && !user && !['/', '/register'].includes(pathname)) {
            router.push('/');
        }
    }, [user, loading, router, pathname]);

    // Se estiver carregando ou o usuário não estiver autenticado, não renderize o layout com sidebar
    // Isso evita o "flash" do sidebar antes do redirecionamento
    if (loading || !user) {
        return (
            <LoadingScreen type='auth' message="Verificando credenciais..." />
        );
    }

    // Se o usuário estiver autenticado, renderize o layout com sidebar
    return (
        <div className="flex min-h-screen">
            {/* <Sidebar /> */}
            <div className="flex-1 flex overflow-x-hidden flex-col"> {/* Novo container para Navbar e Main */}
                <Header />
                <main className="flex-1"> {/* Remova p-8 se já tiver padding no Navbar */}
                    {children}
                </main>
            </div>
        </div>
    );
}