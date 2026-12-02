'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { db } from '@/lib/firebase';
import { collection, query, onSnapshot, orderBy, doc, deleteDoc, where } from 'firebase/firestore';
import { ref, deleteObject } from 'firebase/storage';
import { storage } from '@/lib/firebase';
import { Product, StockMovement } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useSearchParams } from 'next/navigation';
import { useNotification } from '@/components/Notification';
import { useRouter } from 'next/navigation'; // Importado useRouter para navegação programática

// --- Novos Componentes de UI ---
import { motion } from 'framer-motion'; // Alterado de 'motion/react' para 'framer-motion'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Search,
  Filter,
  Plus,
  ArrowLeft,
  Package,
  Edit,
  Trash2,
  AlertTriangle
} from 'lucide-react';
import { LoadingScreen } from '@/components/loading/LoadingScreen';
// --- Fim dos Novos Componentes de UI ---

export default function ProductsListPage() {
  const { role } = useAuth();
  const searchParams = useSearchParams();
  const { addNotification } = useNotification();
  const router = useRouter();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showLowStock, setShowLowStock] = useState(false);
  const [removedQuantitiesMap, setRemovedQuantitiesMap] = useState<Map<string, number>>(new Map());
  const [insertedQuantitiesMap, setInsertedQuantitiesMap] = useState<Map<string, number>>(new Map());

  // --- Estados para o Modal de Confirmação de Exclusão ---
  const [isDeleting, setIsDeleting] = useState(false);
  const [productToDelete, setProductToDelete] = useState<{ id: string; imageUrl?: string } | null>(null);
  // --- Fim dos Estados do Modal ---

  useEffect(() => {
    setShowLowStock(searchParams.get('lowStock') === 'true');
  }, [searchParams]);

  useEffect(() => {
    const unsubscribes: (() => void)[] = [];

    const productsQuery = query(collection(db, 'products'), orderBy('createdAt', 'desc'));
    const unsubscribeProducts = onSnapshot(productsQuery, (snapshot) => {
      const productsList: Product[] = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Product[];
      setProducts(productsList);
      setLoading(false);
    }, (err) => {
      setError("Erro ao carregar produtos. Tente novamente.");
      setLoading(false);
      addNotification("Erro ao carregar produtos.", "error");
    });
    unsubscribes.push(unsubscribeProducts);

    const movementsOutQuery = query(collection(db, 'stockMovements'), where('type', '==', 'saida'));
    const unsubscribeMovementsOut = onSnapshot(movementsOutQuery, (snapshot) => {
      const newRemovedQuantitiesMap = new Map<string, number>();
      snapshot.forEach(doc => {
        const movement = doc.data() as StockMovement;
        const currentRemoved = newRemovedQuantitiesMap.get(movement.productId) || 0;
        newRemovedQuantitiesMap.set(movement.productId, currentRemoved + movement.quantity);
      });
      setRemovedQuantitiesMap(newRemovedQuantitiesMap);
    }, () => {
      addNotification("Erro ao carregar quantidade de itens removidos.", "error");
    });
    unsubscribes.push(unsubscribeMovementsOut);

    const movementsInQuery = query(collection(db, 'stockMovements'), where('type', '==', 'entrada'));
    const unsubscribeMovementsIn = onSnapshot(movementsInQuery, (snapshot) => {
      const newInsertedQuantitiesMap = new Map<string, number>();
      snapshot.forEach(doc => {
        const movement = doc.data() as StockMovement;
        const currentInserted = newInsertedQuantitiesMap.get(movement.productId) || 0;
        newInsertedQuantitiesMap.set(movement.productId, currentInserted + movement.quantity);
      });
      setInsertedQuantitiesMap(newInsertedQuantitiesMap);
    }, () => {
      addNotification("Erro ao carregar quantidade de itens inseridos.", "error");
    });
    unsubscribes.push(unsubscribeMovementsIn);

    return () => unsubscribes.forEach(unsub => unsub());
  }, [addNotification]);

  const filteredProducts = useMemo(() => {
    let currentProducts = products;

    if (showLowStock) {
      currentProducts = currentProducts.filter(p => p.currentStock <= p.minStockLevel);
    }

    if (searchTerm) {
      const lowerCaseSearchTerm = searchTerm.toLowerCase();
      currentProducts = currentProducts.filter(p =>
        p.name.toLowerCase().includes(lowerCaseSearchTerm) ||
        p.sku.toLowerCase().includes(lowerCaseSearchTerm)
      );
    }
    return currentProducts;
  }, [products, showLowStock, searchTerm]);

  const handleConfirmDelete = useCallback(async () => {
    if (!productToDelete) return;

    const { id, imageUrl } = productToDelete;
    setIsDeleting(true);

    try {
      if (imageUrl && imageUrl.startsWith('https://firebasestorage.googleapis.com/')) {
        const imageRef = ref(storage, imageUrl);
        await deleteObject(imageRef);
        addNotification('Imagem do produto excluída do Storage.', 'info');
      }

      await deleteDoc(doc(db, 'products', id));
      addNotification('Produto excluído com sucesso!', 'success');
    } catch (err: any) {
      addNotification(`Erro ao excluir produto: ${err.message || 'Erro desconhecido'}`, "error");
    } finally {
      setIsDeleting(false);
      setProductToDelete(null);
    }
  }, [productToDelete, addNotification]);

  const canManageProducts = role && ['admin', 'estoquista', 'granadmin'].includes(role);
  const lowStockCount = products.filter(p => p.currentStock <= p.minStockLevel).length;

  if (loading) {
    return (
      <ProtectedRoute allowedRoles={['admin', 'estoquista', 'granadmin']}>
        <LoadingScreen type='data' message='Carregando dados...' />
      </ProtectedRoute>
    );
  }

  if (error) {
    return (
      <ProtectedRoute allowedRoles={['admin', 'estoquista', 'granadmin']}>
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative m-8">
          {error}
        </div>
      </ProtectedRoute>
    );
  }

  // Definição das variantes de animação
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
        duration: 0.5,
      }
    }
  };


  return (
    <ProtectedRoute allowedRoles={['admin', 'estoquista', 'granadmin']}>
      <div className="min-h-screen bg-background p-6">
        <motion.div
          className="max-w-7xl mx-auto space-y-6"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {/* Header e Botão de Adicionar */}
          <motion.div variants={itemVariants} className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push('/dashboard')}
                className="flex items-center gap-2"
              >
                <ArrowLeft className="h-4 w-4" />
                Voltar
              </Button>
              <div>
                <h1 className="text-3xl font-bold">Gerenciamento de Produtos</h1>
                <p className="text-muted-foreground">Gerencie seu inventário completo</p>
              </div>
            </div>
            {canManageProducts && (
              <Button
                className="flex items-center gap-2"
                onClick={() => router.push('/products/add')}
              >
                <Plus className="h-4 w-4" />
                Adicionar Produto
              </Button>
            )}
          </motion.div>
          
          {/* Status e Controles de Filtro */}
          <motion.div variants={itemVariants}>
            <Card>
              <CardHeader>
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div className="flex items-center gap-6">
                    {/* Card: Total de Produtos */}
                    <div className="flex items-center gap-2">
                      <Package className="h-5 w-5 text-primary" />
                      <div>
                        <p className="font-medium text-gray-800 dark:text-gray-200">Total de Produtos</p>
                        <p className="text-2xl font-bold text-gray-900 dark:text-gray-50">{products.length}</p>
                      </div>
                    </div>

                    {/* Card: Estoque Baixo */}
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 text-destructive" />
                      <div>
                        <p className="font-medium text-gray-800 dark:text-gray-200">Estoque Baixo</p>
                        <p className="text-2xl font-bold text-destructive">{lowStockCount}</p>
                      </div>
                    </div>
                  </div>

                  {/* Controles de Busca e Filtro */}
                  <div className="flex gap-3 w-full md:w-auto">
                    <div className="relative flex-1 md:w-80">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                      <Input
                        placeholder="Buscar por nome ou SKU..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                    <Button
                      variant={showLowStock ? "default" : "outline"}
                      onClick={() => setShowLowStock(!showLowStock)}
                      className="flex items-center gap-2"
                    >
                      <Filter className="h-4 w-4" />
                      Estoque Baixo
                      {lowStockCount > 0 && (
                        <Badge variant="destructive" className="ml-1">
                          {lowStockCount}
                        </Badge>
                      )}
                    </Button>
                  </div>
                </div>
              </CardHeader>
            </Card>
          </motion.div>

          {/* Tabela de Produtos */}
          <motion.div variants={itemVariants}>
            <Card>
              <CardHeader>
                <div className="flex justify-between items-center">
                  <div>
                    <CardTitle>Lista de Produtos</CardTitle>
                    <CardDescription>
                      {filteredProducts.length} itens {showLowStock ? 'com estoque baixo' : 'encontrados'}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {filteredProducts.length === 0 ? (
                  <div className="text-center py-12">
                    <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-lg font-medium">Nenhum item encontrado</p>
                    <p className="text-muted-foreground">
                      {searchTerm || showLowStock
                        ? 'Tente ajustar os filtros de busca'
                        : 'Adicione seu primeiro item ao estoque'
                      }
                    </p>
                  </div>
                ) : (
                  <div className="rounded-md border overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="min-w-[200px]">Nome</TableHead>
                          <TableHead>SKU</TableHead>
                          <TableHead className="text-center">Estoque Atual</TableHead>
                          <TableHead className="text-center">Qtd. Inserida</TableHead>
                          <TableHead className="text-center">Qtd. Removida</TableHead>
                          <TableHead className="text-center">Unidade</TableHead>
                          <TableHead className="text-center">Localização</TableHead>
                          <TableHead className="text-center">Status</TableHead>
                          {canManageProducts && (
                            <TableHead className="text-center">Ações</TableHead>
                          )}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredProducts.map((product, index) => (
                          <motion.tr
                            key={product.id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.05 }}
                            className="hover:bg-accent/50 transition-colors"
                          >
                            <TableCell>
                              <div>
                                <p className="font-medium">{product.name}</p>
                                {/* <p className="text-xs text-muted-foreground">{product.category}</p> */}
                              </div>
                            </TableCell>
                            <TableCell>
                              <code className="text-xs bg-muted px-2 py-1 rounded">
                                {product.sku}
                              </code>
                            </TableCell>
                            <TableCell className="text-center">
                              <span className={`font-semibold ${
                                product.currentStock <= product.minStockLevel
                                  ? 'text-destructive'
                                  : 'text-foreground'
                              }`}>
                                {product.currentStock}
                              </span>
                            </TableCell>
                            <TableCell className="text-center">
                              <span className="text-green-500 font-medium">
                                +{insertedQuantitiesMap.get(product.id) || 0}
                              </span>
                            </TableCell>
                            <TableCell className="text-center">
                              <span className="text-red-500 font-medium">
                                -{removedQuantitiesMap.get(product.id) || 0}
                              </span>
                            </TableCell>
                            <TableCell className="text-center">
                              <Badge variant="outline">{product.unitOfMeasure}</Badge>
                            </TableCell>
                            <TableCell className="text-center">{product.location || 'N/A'}</TableCell>
                            <TableCell className="text-center">
                              {product.currentStock <= product.minStockLevel ? (
                                <Badge variant="destructive">Estoque Baixo</Badge>
                              ) : (
                                <Badge variant="secondary">Normal</Badge>
                              )}
                            </TableCell>
                            {canManageProducts && (
                              <TableCell className="text-center">
                                <div className="flex items-center justify-center gap-2">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => router.push(`/products/edit/${product.id}`)}
                                    className="h-8 w-8 p-0"
                                  >
                                    <Edit className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setProductToDelete({ id: product.id, imageUrl: product.imageUrl })}
                                    className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                                    disabled={isDeleting}
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                </div>
                              </TableCell>
                            )}
                          </motion.tr>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </motion.div>
      </div>

      {/* Modal de confirmação (pode ser um componente de shadcn, como AlertDialog) */}
      {/* Exemplo: */}
      {productToDelete && (
        <div className="fixed inset-0 bg-[#000000df] backdrop-blur-[3px] flex items-center justify-center p-4 z-[999]">
          <Card className="max-w-md mx-auto">
            <CardHeader>
              <CardTitle>Confirmar Exclusão</CardTitle>
              <CardDescription>Tem certeza que deseja excluir este produto? Esta ação é irreversível.</CardDescription>
            </CardHeader>
            <CardContent className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setProductToDelete(null)}>Cancelar</Button>
              <Button variant="destructive" onClick={handleConfirmDelete} disabled={isDeleting}>
                {isDeleting ? 'Excluindo...' : 'Confirmar Exclusão'}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </ProtectedRoute>
  );
}