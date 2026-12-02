'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { Button } from './ui/button'; // Certifique-se de que o caminho está correto
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './ui/sheet';
import { Separator } from './ui/separator';
import {
  Menu,
  Package,
  LayoutDashboard,
  FileText,
  Users,
  LogOut,
  Shield,
  History,
  Send,
  User,
  GitPullRequestDraft, // Ícone para "Criar Relatório de Missão"
  FileCheck2, // Ícone para "Revisar Relatórios"
  Shuffle, // Ícone para "Movimentações de Estoque"
} from 'lucide-react';
import { NameApp } from './ui/nameapp';

export default function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { role, logout } = useAuth();
  const pathname = usePathname();

  const handleLogout = async () => {
    await logout();
    setIsMenuOpen(false);
  };

  // Mapeamento dos itens do menu, agora com a nova estrutura de ícones e rotas
  const menuItems = [
    {
      href: '/dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      description: 'Visão geral do sistema',
      roles: ['admin', 'tecnico', 'estoquista', 'visualizador', 'pendente', 'granadmin'],
    },
    {
      href: '/products',
      label: 'Produtos',
      icon: Package,
      description: 'Controle de inventário',
      roles: ['admin', 'estoquista', 'visualizador', 'granadmin'],
    },
    {
      href: '/stock-movements',
      label: 'Movimentações de Estoque',
      icon: Shuffle, // Ícone Lucide para "Movimentações"
      description: 'Entrada e saída de itens',
      roles: ['admin', 'estoquista', 'visualizador', 'granadmin'],
    },
    {
      href: '/lv/mission-reports/create',
      label: 'Criar Relatório de Missão',
      icon: GitPullRequestDraft, // Ícone Lucide para "Criar Relatório"
      description: 'Registre suas atividades',
      roles: ['admin', 'tecnico', 'granadmin'],
    },
    {
      href: '/lv/sendings',
      label: 'Meus Relatórios Enviados',
      icon: Send, // Ícone Lucide para "Enviados"
      description: 'Acompanhe seus relatórios',
      roles: ['admin', 'tecnico', 'granadmin'],
    },
    {
      href: '/lv/mission-reports',
      label: 'Revisar Relatórios',
      icon: FileCheck2, // Ícone Lucide para "Revisar"
      description: 'Aprovar ou rejeitar relatórios',
      roles: ['admin', 'estoquista', 'granadmin'],
    },
    {
      href: '/admin/users',
      label: 'Gerenciar Usuários',
      icon: Users,
      description: 'Criar e editar contas',
      roles: ['admin', 'granadmin'],
    },
    {
      href: '/admin/audit-logs',
      label: 'Logs de Auditoria',
      icon: Shield,
      description: 'Rastrear ações do sistema',
      roles: ['admin', 'granadmin'],
    },
  ];

  return (
    <motion.header
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60"
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-0 py-4">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <motion.div
            className="flex items-center gap-3"
            whileHover={{ scale: 1.02 }}
            transition={{ type: 'spring', stiffness: 500 }}
          >
            <Link href="/dashboard" className="flex items-center gap-3">
              <div className="relative">
                <div className="w-10 h-10 bg-gradient-to-br from-primary to-primary/70 rounded-lg flex items-center justify-center">
                  <Package className="h-6 w-6 text-primary-foreground" />
                </div>
                {/* <div className="absolute -top-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-background"></div> */}
              </div>
              <div>
                <h1 className="font-bold text-lg"><NameApp/></h1>
                <p className="text-xs text-muted-foreground">Sistema de Estoque</p>
              </div>
            </Link>
          </motion.div>

          {/* Botão de Menu */}
          <div className="flex items-center gap-3">
            <Sheet open={isMenuOpen} onOpenChange={setIsMenuOpen}>
              <SheetTrigger asChild>
                <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                  <Button variant="outline" size="sm">
                    <Menu className="h-4 w-4" />
                  </Button>
                </motion.div>
              </SheetTrigger>
              <SheetContent className="w-80 overflow-y-scroll px-2 pb-2">
                <SheetHeader>
                  <SheetTitle className="flex items-center gap-2">
                    <Package className="h-5 w-5" />
                    Menu Principal
                  </SheetTitle>
                  <SheetDescription>Acesse as funcionalidades do sistema</SheetDescription>
                </SheetHeader>

                <div className="mt-6 space-y-1">
                  {menuItems.map((item, index) => {
                    const Icon = item.icon;
                    const isActive = pathname === item.href;

                    // Verifica o papel do usuário
                    if (item.roles.includes(role || '')) {
                      return (
                        <motion.div
                          key={item.href}
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: index * 0.05 }}
                        >
                          <Link href={item.href} onClick={() => setIsMenuOpen(false)}>
                            <Button
                              variant={isActive ? 'secondary' : 'ghost'}
                              className="w-full justify-start gap-3 h-auto p-3"
                            >
                              <Icon className="h-4 w-4" />
                              <div className="text-left">
                                <p className="font-medium">{item.label}</p>
                                <p className="text-xs text-muted-foreground">{item.description}</p>
                              </div>
                            </Button>
                          </Link>
                        </motion.div>
                      );
                    }
                    return null;
                  })}
                </div>

                <Separator className="my-1" />

                <div className="space-y-1">
                  <motion.div
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: menuItems.length * 0.05 }}
                  >
                    <Button
                      variant="ghost"
                      className="w-full justify-start gap-3 h-auto px-3 py-2 text-destructive hover:text-destructive"
                      onClick={handleLogout}
                    >
                      <LogOut className="h-4 w-4" />
                      <div className="text-left">
                        <p className="font-medium">Sair</p>
                        <p className="text-xs text-muted-foreground">Encerrar sessão</p>
                      </div>
                    </Button>
                  </motion.div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </motion.header>
  );
}