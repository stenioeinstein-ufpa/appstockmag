// src/app/stock-movements/list/page.tsx
'use client';

import { useEffect, useState, useMemo } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { db } from '@/lib/firebase';
import { collection, query, onSnapshot, orderBy, Timestamp, where } from 'firebase/firestore';
import { Product, StockMovement } from '@/types';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { MdSearch, MdVisibility } from 'react-icons/md';
import { LoadingScreen } from '@/components/loading/LoadingScreen';

// Definindo motivos pré-configurados (mesmos da página de adicionar)
// É importante que esta lista reflita todos os `reason` que podem ser salvos no Firestore
const movementReasons = {
  entrada: [
    { value: 'Compra', label: 'Compra (Novo Estoque)' },
    { value: 'Devolução Cliente', label: 'Devolução de Cliente' },
    { value: 'Ajuste (Entrada)', label: 'Ajuste de Estoque (Entrada)' },
    { value: 'Transferência (Entrada)', label: 'Transferência (Entrada)' },
    { value: 'Inventário (Entrada)', label: 'Acerto de Inventário (Entrada)' },
    { value: 'Retorno de Missão', label: 'Retorno de Itens de Missão' },
  ],
  saida: [
    { value: 'Venda', label: 'Venda' },
    { value: 'Devolução Fornecedor', label: 'Devolução para Fornecedor' },
    { value: 'Ajuste (Saída)', label: 'Ajuste de Estoque (Saída)' },
    { value: 'Descarte', label: 'Descarte' },
    { value: 'Perda', label: 'Perda (Roubo/Dano)' },
    { value: 'Transferência (Saída)', label: 'Transferência (Saída)' },
    { value: 'Inventário (Saída)', label: 'Acerto de Inventário (Saída)' },
    { value: 'Missão', label: 'Missão (Envio de Itens)' },
  ],
};

export default function StockStatementPage() {
  const { role, loading: authLoading } = useAuth();
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedProductDetails, setSelectedProductDetails] = useState<Product | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter states
  const [movementTypeFilter, setMovementTypeFilter] = useState<'all' | 'entrada' | 'saida'>('all');
  const [reasonFilter, setReasonFilter] = useState<string>('all');
  const [startDateFilter, setStartDateFilter] = useState(''); //YYYY-MM-DD
  const [endDateFilter, setEndDateFilter] = useState('');     //YYYY-MM-DD
  const [responsibleUserFilter, setResponsibleUserFilter] = useState<string>('all');

  // Fetch all unique responsible users for the filter
  const [responsibleUsers, setResponsibleUsers] = useState<Array<{ id: string; name: string }>>([]);

  // Fetch all products for the selection dropdown
  useEffect(() => {
    const productsQuery = query(collection(db, 'products'), orderBy('name'));
    const unsubscribeProducts = onSnapshot(productsQuery, (snapshot) => {
      const productsList: Product[] = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Product[];
      setAllProducts(productsList);
      setLoading(false); // Only set loading to false after initial product fetch
    }, (err) => {
      console.error("Erro ao buscar produtos:", err);
      setError("Erro ao carregar lista de produtos.");
      setLoading(false);
    });
    return () => unsubscribeProducts();
  }, []);

  // Fetch movements when selectedProductId or filters change
  useEffect(() => {
    if (!selectedProductId) {
      setMovements([]);
      setSelectedProductDetails(null);
      setResponsibleUsers([]); // Clear responsible users when no product is selected
      return;
    }

    // Get selected product details
    const productDetail = allProducts.find(p => p.id === selectedProductId);
    setSelectedProductDetails(productDetail || null);

    let movementsCollectionRef = collection(db, 'stockMovements');
    let q = query(movementsCollectionRef, where('productId', '==', selectedProductId), orderBy('timestamp', 'desc'));

    if (movementTypeFilter !== 'all') {
      q = query(q, where('type', '==', movementTypeFilter));
    }
    if (reasonFilter !== 'all') {
      q = query(q, where('reason', '==', reasonFilter));
    }
    if (startDateFilter) {
      q = query(q, where('timestamp', '>=', Timestamp.fromDate(new Date(startDateFilter))));
    }
    if (endDateFilter) {
      const endDate = new Date(endDateFilter);
      endDate.setHours(23, 59, 59, 999); // Include the whole end day
      q = query(q, where('timestamp', '<=', Timestamp.fromDate(endDate)));
    }
    if (responsibleUserFilter !== 'all') {
      q = query(q, where('responsibleUser', '==', responsibleUserFilter));
    }

    const unsubscribeMovements = onSnapshot(q, (snapshot) => {
      const movementsList: StockMovement[] = snapshot.docs.map(doc => {
        const data = doc.data();
        let movementTimestamp: Date;

        if (data.timestamp instanceof Date) {
          movementTimestamp = data.timestamp;
        } else if (data.timestamp && typeof (data.timestamp as Timestamp).toDate === 'function') {
          movementTimestamp = (data.timestamp as Timestamp).toDate();
        } else {
          movementTimestamp = new Date(); // Fallback
        }

        return {
          id: doc.id,
          productId: data.productId,
          productName: data.productName,
          productSku: data.productSku || 'N/A',
          type: data.type,
          quantity: data.quantity,
          timestamp: movementTimestamp,
          reason: data.reason || 'Sem motivo',
          notes: data.notes || null,
          responsibleUser: data.responsibleUser || 'ID Desconhecido',
          responsibleUserName: data.responsibleUserName || 'Usuário Desconhecido',
          lotNumber: data.lotNumber || undefined,
          expirationDate: data.expirationDate instanceof Timestamp ? data.expirationDate : undefined,
          supplierName: data.supplierName || undefined,
          customerName: data.customerName || undefined,
          originLocation: data.originLocation || undefined,
          destinationLocation: data.destinationLocation || undefined,
          operationReference: data.operationReference || undefined, // Mapeando a referência da operação
        } as StockMovement;
      });
      setMovements(movementsList);

      // Collect unique responsible users for filter dropdown based on fetched movements
      const uniqueResponsibleUsers = new Map<string, string>();
      movementsList.forEach(m => {
        if (m.responsibleUser && m.responsibleUserName) {
          uniqueResponsibleUsers.set(m.responsibleUser, m.responsibleUserName);
        }
      });
      setResponsibleUsers(Array.from(uniqueResponsibleUsers.entries()).map(([id, name]) => ({ id, name })));

    }, (err) => {
      console.error("Erro ao buscar movimentações:", err);
      setError("Erro ao carregar extrato de movimentações. Tente novamente.");
    });

    return () => unsubscribeMovements();
  }, [selectedProductId, movementTypeFilter, reasonFilter, startDateFilter, endDateFilter, responsibleUserFilter, allProducts]);

  // All possible reasons for filtering, combined from all movement types
  const allReasonsCombined = useMemo(() => {
    const reasonsSet = new Set<string>();
    // Adiciona todos os motivos de entrada
    movementReasons.entrada.forEach(r => reasonsSet.add(r.value));
    // Adiciona todos os motivos de saída
    movementReasons.saida.forEach(r => reasonsSet.add(r.value));
    return ['all', ...Array.from(reasonsSet).sort()];
  }, []);

  // Roles allowed to view this page
  const allowedRoles = ['admin', 'estoquista', 'visualizador', 'granadmin'];

  if (authLoading || loading) {
    return (
      <ProtectedRoute allowedRoles={allowedRoles}>
                   <LoadingScreen type='data' message="Carregando" />
       
      </ProtectedRoute>
    );
  }

  if (error) {
    return (
      <ProtectedRoute allowedRoles={allowedRoles}>
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-md relative m-8 shadow-sm dark:bg-red-900 dark:border-red-700 dark:text-red-200">
          <strong className="font-bold">Erro:</strong>
          <span className="block sm:inline ml-2">{error}</span>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute allowedRoles={allowedRoles}>
      <div className="min-h-screen bg-gray-100 p-3 md:p-8 w-screen dark:bg-gray-950 dark:text-gray-100">
        <div className="flex justify-between items-center mb-6 flex-col sm:flex-row text-center sm:text-left">
          <h1 className="text-2xl md:text-3xl text-gray-800 font-bold mb-4 sm:mb-0 dark:text-gray-100">
            <Link href="/dashboard" className='mr-[8px] text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'>
              {`<`}
            </Link>
            Extrato de Movimentações
          </h1>
        </div>

        {/* Product Selection and Filters Section */}
        <div className="bg-white p-6 rounded-lg shadow-md mb-6 dark:bg-gray-900">
          <h2 className="text-xl font-semibold text-gray-800 mb-4 flex items-center dark:text-gray-100">
            <MdSearch className="mr-2" /> Selecionar Produto e Filtrar
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Product Selection */}
            <div className="md:col-span-2">
              <label htmlFor="productSelect" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Selecione o Produto <span className="text-red-500">*</span></label>
              <select
                id="productSelect"
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              >
                <option value="" disabled>Selecione um produto para ver o extrato</option>
                {allProducts.map(product => (
                  <option key={product.id} value={product.id}>
                    {product.name} (SKU: {product.sku})
                  </option>
                ))}
              </select>
              {selectedProductDetails && (
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                  Estoque atual: {selectedProductDetails.currentStock} {selectedProductDetails.unitOfMeasure}
                </p>
              )}
            </div>

            {/* Movement Type Filter */}
            <div>
              <label htmlFor="movementType" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Tipo</label>
              <select
                id="movementType"
                value={movementTypeFilter}
                onChange={(e) => setMovementTypeFilter(e.target.value as 'all' | 'entrada' | 'saida')}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              >
                <option value="all">Todos</option>
                <option value="entrada">Entrada</option>
                <option value="saida">Saída</option>
              </select>
            </div>
            {/* Specific Reason Filter */}
            <div>
              <label htmlFor="reasonFilter" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Motivo</label>
              <select
                id="reasonFilter"
                value={reasonFilter}
                onChange={(e) => setReasonFilter(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              >
                {allReasonsCombined.map(reason => (
                  <option key={reason} value={reason}>
                    {reason === 'all' ? 'Todos os Motivos' : reason}
                  </option>
                ))}
              </select>
            </div>
            {/* Responsible User Filter */}
            <div>
              <label htmlFor="responsibleUser" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Responsável</label>
              <select
                id="responsibleUser"
                value={responsibleUserFilter}
                onChange={(e) => setResponsibleUserFilter(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              >
                <option value="all">Todos</option>
                {responsibleUsers.map(user => (
                  <option key={user.id} value={user.id}>{user.name}</option>
                ))}
              </select>
            </div>
            {/* Start Date Filter */}
            <div>
              <label htmlFor="startDate" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Data de Início</label>
              <input
                type="date"
                id="startDate"
                value={startDateFilter}
                onChange={(e) => setStartDateFilter(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              />
            </div>
            {/* End Date Filter */}
            <div>
              <label htmlFor="endDate" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Data Final</label>
              <input
                type="date"
                id="endDate"
                value={endDateFilter}
                onChange={(e) => setEndDateFilter(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Movements Table */}
        {!selectedProductId ? (
          <div className="bg-white p-6 rounded-lg shadow-md text-center dark:bg-gray-800">
            <p className="text-gray-600 text-lg dark:text-gray-400">Por favor, selecione um produto para visualizar seu extrato de movimentações.</p>
          </div>
        ) : movements.length === 0 ? (
          <div className="bg-white p-6 rounded-lg shadow-md text-center dark:bg-gray-800">
            <p className="text-gray-600 text-lg dark:text-gray-400">Nenhuma movimentação encontrada para o produto selecionado com os filtros aplicados.</p>
          </div>
        ) : (
          <div className="overflow-x-scroll bg-white rounded-lg shadow-md border border-gray-200 dark:bg-gray-800 dark:border-gray-700">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-700">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-300">Data/Hora</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden sm:table-cell dark:text-gray-300">SKU</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-300">Tipo</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-300">Motivo</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-300">Quantidade</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-300">Estoque Atual</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden lg:table-cell dark:text-gray-300">Responsável</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden md:table-cell dark:text-gray-300">Referência da Operação</th> {/* NOVA COLUNA */}
                  {/* Campos condicionais adicionais */}
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden xl:table-cell dark:text-gray-300">Lote</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden xl:table-cell dark:text-gray-300">Validade</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden xl:table-cell dark:text-gray-300">Fornecedor/Cliente</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden xl:table-cell dark:text-gray-300">Origem/Destino</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-300">Ações</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200 dark:bg-gray-800 dark:divide-gray-700">
                {movements.map((movement) => {
                  const productInfo = selectedProductDetails; // Use o produto selecionado diretamente aqui
                  const unitOfMeasure = productInfo ? productInfo.unitOfMeasure : '';

                  return (
                    <tr key={movement.id} className="hover:bg-gray-50 transition-colors duration-150 dark:hover:bg-gray-700">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">
                        {movement.timestamp.toLocaleString('pt-BR')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 hidden sm:table-cell dark:text-gray-300">{movement.productSku}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className={`px-2 border inline-flex text-xs leading-5 font-semibold rounded-full ${
                          movement.type === 'entrada'
                            ? 'bg-green-100 border-green-400 text-green-800 dark:bg-green-800 dark:border-green-600 dark:text-green-100'
                            : 'bg-red-100 border-red-400 text-red-800 dark:bg-red-800 dark:border-red-600 dark:text-red-100'
                        }`}>
                          {movement.type === 'entrada' ? 'Entrada' : 'Saída'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">{movement.reason}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">{movement.quantity} {unitOfMeasure}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">
                        {productInfo?.currentStock !== undefined ? `${productInfo.currentStock} ${unitOfMeasure}` : 'N/A'}
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 hidden lg:table-cell dark:text-gray-300">{movement.responsibleUserName}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 hidden md:table-cell dark:text-gray-300">
                        {movement.operationReference || 'N/A'} {/* Exibição da referência da operação */}
                      </td>
                      {/* Campos condicionais */}
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 hidden xl:table-cell dark:text-gray-300">{movement.lotNumber || 'N/A'}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 hidden xl:table-cell dark:text-gray-300">
                        {movement.expirationDate ? movement.expirationDate.toDate().toLocaleDateString('pt-BR') : 'N/A'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 hidden xl:table-cell dark:text-gray-300">
                        {movement.supplierName || movement.customerName || 'N/A'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 hidden xl:table-cell dark:text-gray-300">
                        {movement.originLocation && movement.destinationLocation
                          ? `${movement.originLocation} -> ${movement.destinationLocation}`
                          : movement.originLocation || movement.destinationLocation || 'N/A'}
                      </td>
                      {/* CÉLULA DE AÇÕES (Botão Ver Comprovante) */}
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <Link href={`/stock-movements/statement/${movement.id}/receipt`} className="text-indigo-600 hover:text-indigo-900 inline-flex items-center dark:text-indigo-400 dark:hover:text-indigo-300">
                          <MdVisibility className="mr-1" /> Ver Comprovante
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
