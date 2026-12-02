// src/app/dashboard/page.tsx
'use client';

import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import { useAuth } from '@/context/AuthContext';
import { useState, useEffect, useCallback, useRef } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, onSnapshot, getCountFromServer, orderBy, limit, where, Timestamp } from 'firebase/firestore';
import { Product, StockMovement } from '@/types';
import { useNotification } from '@/components/Notification';
import { MdInfo, MdWarning } from 'react-icons/md';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { motion } from 'framer-motion';
import { AlertTriangle, History, Eye, FileBarChart, FileText, Package, Plus, Send, Shield, Users, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { LoadingScreen } from '@/components/loading/LoadingScreen';

export default function DashboardPage() {
  const { user, role, loading: authLoading } = useAuth();
  const { addNotification } = useNotification();

  const [totalProducts, setTotalProducts] = useState<number | null>(null);
  const [lowStockProducts, setLowStockProducts] = useState<number | null>(null);
  const [latestMovements, setLatestMovements] = useState<StockMovement[]>([]);
  const [pendingMissionReportsCount, setPendingMissionReportsCount] = useState<number | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [selectedAction, setSelectedAction] = useState<string | null>(null);

  // Use a useRef to control whether a notification has already been shown for the current low stock count
  const hasNotifiedLowStock = useRef(false);

  // Callback function to fetch all dashboard data
  const fetchDashboardData = useCallback(() => {
    const unsubscribes: (() => void)[] = [];

    // Only proceed if auth is loaded and user is available
    if (authLoading || !user) {
      setLoadingDashboard(false);
      return () => unsubscribes.forEach(unsub => unsub()); // Return an empty unsubscribe function
    }

    setLoadingDashboard(true);

    const fetchData = async () => {
      try {
        // Total product count (fetch once using getCountFromServer for efficiency)
        const productsColRef = collection(db, 'products');
        const productCountSnapshot = await getCountFromServer(productsColRef);
        setTotalProducts(productCountSnapshot.data().count);

        // Low stock products (real-time monitoring using onSnapshot)
        // We fetch all products and filter locally for low stock to avoid Firestore limitations
        // with complex queries combining `where` and `orderBy` on different fields.
        const lowStockQuery = query(productsColRef);
        const lowStockUnsubscribe = onSnapshot(lowStockQuery, (snapshot) => {
          let lowCount = 0;
          snapshot.forEach(doc => {
            const product = doc.data() as Product;
            if (product.currentStock <= product.minStockLevel) {
              lowCount++;
            }
          });
          setLowStockProducts(lowCount);
        }, (error) => {
          console.error("Erro ao monitorar estoque baixo:", error);
          addNotification("Erro ao carregar dados de estoque baixo.", "error");
        });
        unsubscribes.push(lowStockUnsubscribe);

        // Latest 5 movements (real-time monitoring)
        // Orders by timestamp in descending order and limits to 5 documents.
        const movementsQuery = query(collection(db, 'stockMovements'), orderBy('timestamp', 'desc'), limit(5));
        const movementsUnsubscribe = onSnapshot(movementsQuery, (snapshot) => {
          const movementsList: StockMovement[] = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
              id: doc.id,
              // Ensure timestamp is a Date object for display purposes
              timestamp: data.timestamp instanceof Timestamp ? data.timestamp.toDate() : new Date(),
              ...data,
            } as StockMovement;
          });
          setLatestMovements(movementsList);
        }, (error) => {
          console.error("Erro ao monitorar movimentações:", error);
          // Only notify admin/estoquista about movement errors
          if (['admin', 'estoquista', 'granadmin'].includes(role || '')) {
            addNotification("Erro ao carregar últimas movimentações.", "error");
          }
        });
        unsubscribes.push(movementsUnsubscribe);

        // Monitor pending mission reports (real-time)
        // This is visible only to 'admin', 'estoquista', and 'granadmin' roles.
        if (['admin', 'estoquista', 'granadmin'].includes(role || '')) {
          const pendingReportsQuery = query(
            collection(db, 'missionReports'),
            where('status', '==', 'pending')
          );
          const pendingReportsUnsubscribe = onSnapshot(pendingReportsQuery, (snapshot) => {
            setPendingMissionReportsCount(snapshot.size);
          }, (error) => {
            console.error("Erro ao monitorar relatórios pendentes:", error);
            addNotification("Erro ao carregar contagem de relatórios pendentes.", "error");
          });
          unsubscribes.push(pendingReportsUnsubscribe);
        }

      } catch (err) {
        console.error("Erro ao carregar dados do dashboard:", err);
        addNotification("Erro ao carregar dados do dashboard.", "error");
      } finally {
        setLoadingDashboard(false);
      }
    };

    fetchData();
    // Return a cleanup function to unsubscribe from all Firestore listeners
    return () => {
      unsubscribes.forEach(unsub => unsub());
    };
  }, [user, authLoading, addNotification, role]); // 'role' added to dependencies for conditional fetching

  // useEffect to call the data fetching function on component mount
  useEffect(() => {
    const unsubscribe = fetchDashboardData();
    return () => unsubscribe();
  }, [fetchDashboardData]);

  // useEffect to handle notifications for low stock products
  useEffect(() => {
    // Only attempt to notify if lowStockProducts is not null, dashboard is not loading,
    // and the user role is 'admin', 'estoquista', or 'granadmin'.
    if (lowStockProducts !== null && !loadingDashboard && (role === 'admin' || role === 'estoquista' || role === 'granadmin')) {
      if (lowStockProducts > 0 && !hasNotifiedLowStock.current) {
        addNotification(
          `Atenção! ${lowStockProducts} produtos estão com estoque baixo.`,
          "warning",
          5000 // Keep the notification visible for 5 seconds
        );
        hasNotifiedLowStock.current = true; // Mark that a notification has been displayed
      } else if (lowStockProducts === 0 && hasNotifiedLowStock.current) {
        // If the low stock issue is resolved (count returns to zero), notify success and reset flag.
        addNotification("Ótima notícia! Todos os produtos com estoque baixo foram reabastecidos.", "success", 3000);
        hasNotifiedLowStock.current = false; // Reset the flag to allow future notifications
      }
    }
  }, [lowStockProducts, loadingDashboard, addNotification, role]); // 'role' added to dependencies for notification logic

  // Define roles allowed to view the main dashboard content
  const canViewMainDashboard = ['admin', 'tecnico', 'estoquista', 'visualizador', 'granadmin'].includes(role || '');

  // Display loading spinner while authentication or dashboard data is loading
  if (authLoading || (loadingDashboard && user)) {
    return (
      <ProtectedRoute allowedRoles={['admin', 'tecnico', 'estoquista', 'visualizador', 'pendente', 'granadmin']}>
        <LoadingScreen type="auth" 
        message="Autenticando usuário..." />
      </ProtectedRoute>
    );
  }

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: {
      y: 0,
      opacity: 1,
      transition: {
        duration: 0.5
      }
    }
  };

  const handleActionClick = (action: string) => {
    setSelectedAction(action);
    setTimeout(() => setSelectedAction(null), 1000);
  };

  return (
    <ProtectedRoute allowedRoles={['admin', 'tecnico', 'estoquista', 'visualizador', 'pendente', 'granadmin']}>
      <div className={`min-h-screen bg-background p-4 sm:p-6 md:p-8`}>
        <div className="max-w-7xl mx-auto">
          {/* Dashboard Header Section */}

          <motion.div variants={itemVariants} className="mb-8">
            <h1 className="text-xl mb-2">Gerencie seu inventário de forma eficiente</h1>
            <p className="text-muted-foreground">Bem-vindo, {/*{user?.displayName || user?.email?.split('@')[0]}! (<span className="capitalize">{role}</span>)*/} User Gran Admin</p>
          </motion.div>

          {/* Low Stock Alert - Visible to 'admin', 'estoquista', 'granadmin' roles */}
          {['admin', 'estoquista', 'granadmin'].includes(role || '') && lowStockProducts !== null && lowStockProducts > 0 && (
            <div className="bg-yellow-100 dark:bg-yellow-900/30 border-l-4 border-yellow-500 text-yellow-800 dark:text-yellow-300 p-4 mb-8 flex items-center rounded-md animate-pulse" role="alert">
              <MdWarning size={24} className="mr-3 flex-shrink-0" />
              <div>
                <p className="font-bold">Atenção!</p>
                <p>{lowStockProducts} produtos estão com estoque baixo. Por favor, verifique e reabasteça o estoque.</p>
                <Link href="/products?lowStock=true" className="text-yellow-700 dark:text-yellow-400 hover:underline text-sm mt-1 inline-block">
                  Ver produtos com estoque baixo
                </Link>
              </div>
            </div>
          )}

          {/* Pending User Message - Visible only to 'pendente' role */}
          {role === 'pendente' && (
            <div className="bg-blue-100 dark:bg-blue-900/30 border-l-4 border-blue-500 text-blue-800 dark:text-blue-300 p-4 mb-8 flex items-center rounded-md" role="alert">
              <MdInfo size={24} className="mr-3 flex-shrink-0" />
              <div>
                <p className="font-bold">Acesso Pendente</p>
                <p>Seu acesso está pendente de aprovação por um administrador. Você será notificado quando for liberado.</p>
              </div>
            </div>
          )}

          {selectedAction && (
            <motion.div
              initial={{ opacity: 0, y: -50 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -50 }}
              className="fixed top-4 right-4 z-50"
            >
              <Alert className="bg-primary text-primary-foreground border-primary">
                <TrendingUp className="h-4 w-4" />
                <AlertDescription>
                  Ação "{selectedAction}" executada com sucesso!
                </AlertDescription>
              </Alert>
            </motion.div>
          )}

          {canViewMainDashboard ? (
            <>

              <motion.div
                className="max-w-7xl mx-auto space-y-6"
                variants={containerVariants}
                initial="hidden"
                animate="visible"
              >

                <motion.div
                  variants={itemVariants}
                  className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8"
                >
                  {['admin', 'estoquista', 'granadmin'].includes(role || '') && (
                    <Card className="hover:shadow-lg transition-shadow duration-300">
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total de Itens</CardTitle>
                        <Package className="h-4 w-4 text-muted-foreground" />
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{totalProducts !== null ? totalProducts : '...'}</div>
                        <p className="text-xs text-muted-foreground">produtos em estoque</p>
                      </CardContent>
                    </Card>
                  )}

                  {['admin', 'estoquista', 'granadmin'].includes(role || '') && (
                    <Card className="hover:shadow-lg transition-shadow duration-300">
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Estoque Baixo</CardTitle>
                        <AlertTriangle className="h-4 w-4 text-destructive" />
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold text-destructive">{lowStockProducts !== null ? lowStockProducts : '...'}</div>
                        <p className="text-xs text-muted-foreground">itens precisam de reposição</p>
                      </CardContent>
                    </Card>
                  )}

                  <Card className="hover:shadow-lg transition-shadow duration-300">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Usuários Ativos</CardTitle>
                      <Users className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold"></div>
                      <p className="text-xs text-muted-foreground">usuários no sistema</p>
                    </CardContent>
                  </Card>
                </motion.div>


                {/* Ações Rápidas */}
                <motion.div variants={itemVariants}>
                  <Card>
                    <CardHeader>
                      <CardTitle>Ações Rápidas</CardTitle>
                      <CardDescription>Acesse rapidamente as principais funcionalidades</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {['admin', 'estoquista', 'granadmin'].includes(role || '') && (
                          <>
                            <motion.div
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                            >
                              <Link href="/stock-movements/add">
                                <Button
                                  className="w-full h-20 flex flex-col gap-2 bg-primary/10 hover:bg-primary/20 text-primary border-primary/20"
                                  variant="outline"
                                >
                                  <Plus className="h-5 w-5" />
                                  <span className="text-xs">Registrar Movimentação</span>
                                </Button>
                              </Link>
                            </motion.div>

                            <motion.div
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                            >
                              <Link href="/products">
                                <Button
                                  className="w-full h-20 flex flex-col gap-2"
                                  variant="outline"
                                >
                                  <Package className="h-5 w-5" />
                                  <span className="text-xs">Gerenciar Itens</span>
                                </Button>
                              </Link>
                            </motion.div>
                          </>
                        )}

                        {['admin', 'tecnico', 'granadmin'].includes(role || '') && (
                          <motion.div
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                          >
                            <Link href="/lv/mission-reports/create">
                              <Button
                                className="w-full h-20 flex flex-col gap-2"
                                variant="outline"
                              >
                                <FileText className="h-5 w-5" />
                                <span className="text-xs">Criar Relatório</span>
                              </Button>
                            </Link>
                          </motion.div>
                        )}

                        {['admin', 'estoquista', 'granadmin'].includes(role || '') && (
                          <motion.div
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                          >
                            <Link href="/lv/mission-reports">
                              <Button
                                className="w-full h-20 flex flex-col gap-2"
                                variant="outline"
                              >
                                <div className='flex items-center gap-2'>
                                  <Eye className="h-5 w-5" />
                                  {pendingMissionReportsCount !== null && pendingMissionReportsCount > 0 && (
                                  <Badge >
                                    {pendingMissionReportsCount}
                                  </Badge>
                                )}
                                </div>
                                <span className="text-xs">Revisar Relatórios</span>

                              </Button>
                            </Link>
                          </motion.div>
                        )}

                        {['admin', 'tecnico', 'granadmin'].includes(role || '') && (
                          <motion.div
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                          >
                            <Link href="/lv/sendings">
                              <Button
                                className="w-full h-20 flex flex-col gap-2"
                                variant="outline"
                              >
                                <Send className="h-5 w-5" />
                                <span className="text-xs">Relatórios Enviados</span>
                              </Button>
                            </Link>
                          </motion.div>
                        )}

                        {['admin', 'granadmin'].includes(role || '') && (
                          <motion.div
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                          >
                            <Link href="/admin/audit-logs">
                              <Button
                                className="w-full h-20 flex flex-col gap-2"
                                variant="outline"
                              >
                                <Shield className="h-5 w-5" />
                                <span className="text-xs">Logs de Auditoria</span>
                              </Button>
                            </Link>
                          </motion.div>
                        )}

                        {['admin', 'granadmin'].includes(role || '') && (
                          <motion.div
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                          >
                            <Link href="/admin/users">
                              <Button
                                className="w-full h-20 flex flex-col gap-2"
                                variant="outline"
                              >
                                <Users className="h-5 w-5" />
                                <span className="text-xs">Gerenciar Usuários</span>
                              </Button>
                            </Link>
                          </motion.div>
                        )}

                        {['admin', 'estoquista', 'visualizador', 'granadmin'].includes(role || '') && (
                          <motion.div
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                          >
                            <Link href="/stock-movements/statement">
                              <Button
                                className="w-full h-20 flex flex-col gap-2"
                                variant="outline"
                              >
                                <FileBarChart className="h-5 w-5" />
                                <span className="text-xs">Ver Extrato</span>
                              </Button>
                            </Link>
                          </motion.div>
                        )}

                        {['admin', 'estoquista', 'visualizador', 'granadmin'].includes(role || '') && (
                          <motion.div
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                          >
                            <Link href="/stock-movements">
                              <Button
                                className="w-full h-20 flex flex-col gap-2"
                                variant="outline"
                              >
                                <History className="h-5 w-5" />
                                <span className="text-xs">Histórico Completo</span>
                              </Button>
                            </Link>
                          </motion.div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>

                {['admin', 'estoquista', 'visualizador', 'granadmin'].includes(role || '') && (
                  <motion.div variants={itemVariants}>
                    <Card>
                      <CardHeader className="flex flex-col-reverse gap-8 sm:gap-0 sm:flex-row items-center justify-between">
                        <div className='flex flex-col items-center sm:items-start'>
                          <CardTitle>Últimas Movimentações</CardTitle>
                          <CardDescription>5 movimentações mais recentes do estoque</CardDescription>
                        </div>
                        <div className="flex gap-2">
                          <Link href="/stock-movements/statement">
                            <Button size="sm" variant="outline" onClick={() => handleActionClick('extrato')}>
                              <FileBarChart className="h-4 w-4 mr-2" />
                              Ver Extrato
                            </Button>
                          </Link>
                          <Link href="/stock-movements">
                            <Button size="sm" variant="outline" onClick={() => handleActionClick('historico')}>
                              <History className="h-4 w-4 mr-2" />
                              Histórico Completo
                            </Button>
                          </Link>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          {latestMovements.map((movement) => (
                            <motion.div
                              key={movement.id}
                              initial={{ opacity: 0, x: -20 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: 0.1 }}
                              className="flex items-center justify-between p-4 border rounded-lg hover:bg-accent/50 transition-colors duration-200"
                            >
                              <div className="flex items-center space-x-4">
                                <div className={`p-2 rounded-full ${movement.type === 'entrada'
                                  ? 'bg-green-500/20 text-green-400'
                                  : 'bg-red-500/20 text-red-400'
                                  }`}>
                                  {movement.type === 'entrada' ? (
                                    <TrendingUp className="h-4 w-4" />
                                  ) : (
                                    <TrendingUp className="h-4 w-4 rotate-180" />
                                  )}
                                </div>
                                <div>
                                  <p className="font-medium">{movement.productName}</p>
                                  <p className="text-sm text-muted-foreground">{movement.reason}</p>
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="flex items-center gap-2">
                                  <Badge variant={movement.type === 'entrada' ? 'default' : 'destructive'}>
                                    {movement.type === 'entrada' ? '+' : '-'}{movement.quantity}
                                  </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                  {movement.responsibleUserName} • {movement.timestamp instanceof Date ? movement.timestamp.toLocaleDateString('pt-BR') : 'N/A'}
                                </p>
                              </div>
                            </motion.div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                )}

              </motion.div>

            </>
          ) : (
            // Message for users without permission to view main content (excluding 'pendente' role, as they have their own message)
            role !== 'pendente' && (
              <div className="bg-blue-100 dark:bg-blue-900/30 border-l-4 border-blue-500 text-blue-800 dark:text-blue-300 p-4 mb-8 flex items-center rounded-md" role="alert">
                <MdInfo className="mr-3 flex-shrink-0" size={24} />
                <div>
                  <p className="font-bold">Acesso Limitado</p>
                  <p>Seu papel atual não permite visualizar o conteúdo completo do dashboard. Entre em contato com um administrador para mais informações.</p>
                </div>
              </div>
            )
          )}
        </div>
      </div >
    </ProtectedRoute >
  );
}
