// src/components/Sidebar.tsx (ALTERADO para React Icons)
'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { usePathname } from 'next/navigation';

// Importe os ícones que você precisa do react-icons
// Exemplo: de 'react-icons/md' para Material Design Icons
import {
  MdDashboard,
  MdInventory,
  MdSyncAlt,
  MdAssignment,
  MdPeople,
  MdHistory,
  MdReviews,
  MdLogout,
} from 'react-icons/md'; // Você pode escolher de outros pacotes como Fa (Font Awesome), Io (Ionicons), etc.

export default function Sidebar() {
  const { role, logout } = useAuth();
  const pathname = usePathname();
  // const { isSidebarOpen, closeSidebar } = useSidebar();

  const handleLogout = async () => {
    await logout();
  };

  const menuItems = [
    { href: '/dashboard', label: 'Dashboard', icon: MdDashboard, roles: ['admin', 'tecnico', 'estoquista', 'visualizador', 'pendente'] },
    { href: '/products', label: 'Produtos', icon: MdInventory, roles: ['admin', 'estoquista'] },
    { href: '/stock-movements', label: 'Movimentações de Estoque', icon: MdSyncAlt, roles: ['admin', 'estoquista', 'visualizador'] },

    { href: '/admin/users', label: 'Gerenciar Usuários', icon: MdPeople, roles: ['admin'] },
    { href: '/admin/audit-logs', label: 'Logs de Auditoria', icon: MdHistory, roles: ['admin'] },
    { href: '/lv/mission-reports/create', label: 'Criar Relatório de Missão', icon: MdAssignment, roles: ['admin', 'tecnico'] },
    { href: '/lv/mission-reports', label: 'Revisar Relatórios de Missão', icon: MdReviews, roles: ['admin'] },
  ];

  return (
    <>
      <ul className="space-y-4">
        {menuItems.map((item) => {
          const IconComponent = item.icon; // Pega o componente do ícone
          return (
            ((item.roles.includes(role || '')) || (item.roles.includes('pendente') && role === 'pendente')) && (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`flex items-center space-x-2 p-2 rounded-md ${pathname === item.href ? 'bg-gray-700' : 'hover:bg-gray-700'}`}
                // onClick={closeSidebar}
                >
                  <IconComponent size={24} />
                  <span>{item.label}</span>
                </Link>
              </li>
            )
          );
        })}
      </ul>
      <button
        onClick={handleLogout}
        className="flex items-center space-x-2 p-2 rounded-md hover:bg-gray-700 w-full text-left"
      >
        <MdLogout size={24} />
        <span>Sair</span>
      </button>

    </>
  );
}