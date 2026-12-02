'use client';

import { useEffect, useState, useMemo } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { db } from '@/lib/firebase';
import { collection, query, onSnapshot, orderBy, Timestamp, where } from 'firebase/firestore';
import { Product, StockMovement } from '@/types';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { MdAdd, MdFilterList } from 'react-icons/md';
import { LoadingScreen } from '@/components/loading/LoadingScreen';

export default function StockMovementsListPage() {
  const { role, loading: authLoading } = useAuth();
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loadingMovements, setLoadingMovements] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Using a Map to store full Product objects for quick lookup
  const [productsMap, setProductsMap] = useState<Map<string, Product>>(new Map());
  const [loadingProducts, setLoadingProducts] = useState(true);

  // Filter states
  const [productSearchTerm, setProductSearchTerm] = useState('');
  const [movementTypeFilter, setMovementTypeFilter] = useState<'all' | 'entrada' | 'saida'>('all');
  const [reasonFilter, setReasonFilter] = useState<string>('all');
  const [startDateFilter, setStartDateFilter] = useState(''); //YYYY-MM-DD
  const [endDateFilter, setEndDateFilter] = useState('');     //YYYY-MM-DD
  const [responsibleUserFilter, setResponsibleUserFilter] = useState<string>('all');

  // Defined reasons for stock movements (can be dynamic if needed in future)
  const allPossibleReasons = useMemo(() => [
    'all', 'Compra', 'Venda', 'Devolução Cliente', 'Devolução Fornecedor',
    'Ajuste (Entrada)', 'Ajuste (Saída)', 'Transferência', 'Descarte', 'Perda', 'Inventário'
  ], []);

  // Fetch all unique responsible users for the filter
  const [responsibleUsers, setResponsibleUsers] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    const unsubscribes: (() => void)[] = [];

    // Listener for products (to get current stock and other details)
    const productsQuery = query(collection(db, 'products'));
    const unsubscribeProducts = onSnapshot(productsQuery, (snapshot) => {
      const newProductsMap = new Map<string, Product>();
      snapshot.forEach(doc => {
        // Assuming Product type already has an 'id' field, so just add it.
        // If 'id' is not part of the Product type, you might need to add it to your type definition.
        const productData = { id: doc.id, ...doc.data() } as Product;
        newProductsMap.set(doc.id, productData);
      });
      setProductsMap(newProductsMap);
      setLoadingProducts(false);
    }, (err) => {
      console.error("Erro ao buscar produtos para o mapa:", err);
      setLoadingProducts(false);
      setError("Erro ao carregar dados dos produtos.");
    });
    unsubscribes.push(unsubscribeProducts);

    // Listener for stock movements with filters
    let movementsCollectionRef = collection(db, 'stockMovements');
    let q = query(movementsCollectionRef, orderBy('timestamp', 'desc'));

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
    // Note: Filtering by responsibleUser will require another 'where' clause,
    // which might require a composite index if combined with 'timestamp' or 'reason'.
    if (responsibleUserFilter !== 'all') {
      q = query(q, where('responsibleUser', '==', responsibleUserFilter));
    }

    // IMPORTANT: If you combine `where` clauses on different fields with `orderBy`,
    // Firestore will require a composite index. Check the Firebase console to create
    // the necessary indexes if the query fails. E.g., orderBy('timestamp'), where('reason').

    const unsubscribeMovements = onSnapshot(q, (snapshot) => {
      const movementsList: StockMovement[] = snapshot.docs.map(doc => {
        const data = doc.data();
        let movementTimestamp: Date;

        if (data.timestamp instanceof Date) {
          movementTimestamp = data.timestamp;
        } else if (data.timestamp && typeof (data.timestamp as Timestamp).toDate === 'function') {
          movementTimestamp = (data.timestamp as Timestamp).toDate();
        } else {
          movementTimestamp = new Date(); // Fallback for invalid timestamps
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
          // Assuming lotNumber, expirationDate exist on StockMovement type for advanced tracking
          lotNumber: data.lotNumber || undefined,
          expirationDate: data.expirationDate instanceof Timestamp ? data.expirationDate : undefined,
          operationReference: data.operationReference || undefined, // Mapeando a referência da operação
        } as StockMovement;
      });
      setMovements(movementsList);

      // Collect unique responsible users for filter dropdown
      const uniqueResponsibleUsers = new Map<string, string>();
      movementsList.forEach(m => {
        if (m.responsibleUser && m.responsibleUserName) {
          uniqueResponsibleUsers.set(m.responsibleUser, m.responsibleUserName);
        }
      });
      setResponsibleUsers(Array.from(uniqueResponsibleUsers.entries()).map(([id, name]) => ({ id, name })));

      setLoadingMovements(false);
    }, (err) => {
      console.error("Erro ao buscar movimentações:", err);
      setError("Erro ao carregar histórico de movimentações. Tente novamente.");
      setLoadingMovements(false);
    });
    unsubscribes.push(unsubscribeMovements);

    return () => unsubscribes.forEach(unsub => unsub());
  }, [movementTypeFilter, reasonFilter, startDateFilter, endDateFilter, responsibleUserFilter]); // Dependencies for Firestore query

  // Client-side filter for product search term (name/SKU)
  const filteredMovements = useMemo(() => {
    let currentMovements = movements;

    if (productSearchTerm) {
      const lowerCaseSearchTerm = productSearchTerm.toLowerCase();
      currentMovements = currentMovements.filter(movement =>
        movement.productName.toLowerCase().includes(lowerCaseSearchTerm) ||
        movement.productSku?.toLowerCase().includes(lowerCaseSearchTerm)
      );
    }
    return currentMovements;
  }, [movements, productSearchTerm]);

  // Roles allowed to view this page
  const allowedRoles = ['admin', 'estoquista', 'visualizador', 'granadmin'];

  // Overall loading check
  if (authLoading || loadingMovements || loadingProducts) {
    return (
      <ProtectedRoute allowedRoles={allowedRoles}>
                    <LoadingScreen type='data' message="Carregando" />
        
      </ProtectedRoute>
    );
  }

  // Error display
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

  // Roles allowed to add new movements
  const canAddMovements = role && ['admin', 'estoquista', 'granadmin'].includes(role);

  return (
    <ProtectedRoute allowedRoles={allowedRoles}>
      <div className="min-h-[100%] h-[auto] bg-gray-100 p-3 md:p-8 w-screen dark:bg-gray-950 dark:text-gray-100">
        <div className="flex justify-between items-center mb-6 flex-col sm:flex-row text-center sm:text-left">
          <h1 className="text-2xl md:text-3xl text-gray-800 font-bold mb-4 sm:mb-0 dark:text-gray-100">
            <Link href="/dashboard" className='mr-[8px]'>
              {`<`}
            </Link>
            Histórico de Movimentações de Estoque
          </h1>
          <div className="flex items-center space-x-4"> {/* Added a div for alignment */}
            {/* <ThemeToggle /> Add the ThemeToggle component here */}
            {canAddMovements && (
              <Link href="/stock-movements/add" className="py-2 px-4 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors duration-200 flex items-center space-x-2">
                <MdAdd size={20} />
                <span>Nova Movimentação</span>
              </Link>
            )}
          </div>
        </div>

        {/* Filters Section */}
        <div className="bg-white p-6 rounded-lg shadow-md mb-6 dark:bg-gray-900">
          <h2 className="text-xl font-semibold text-gray-800 mb-4 flex items-center dark:text-gray-100">
            <MdFilterList className="mr-2" /> Filtrar Movimentações
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Product Search */}
            <div>
              <label htmlFor="productSearch" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Buscar Produto (Nome/SKU)</label>
              <input
                type="text"
                id="productSearch"
                value={productSearchTerm}
                onChange={(e) => setProductSearchTerm(e.target.value)}
                placeholder="Ex: Teclado, ABC-123"
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              />
            </div>
            {/* Movement Type Filter */}
            <div>
              <label htmlFor="movementType" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Tipo de Movimentação</label>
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
              <label htmlFor="reasonFilter" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Motivo Específico</label>
              <select
                id="reasonFilter"
                value={reasonFilter}
                onChange={(e) => setReasonFilter(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              >
                {allPossibleReasons.map(reason => (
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
                <option value="all">Todos os Responsáveis</option>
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
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Movements Table */}
        {filteredMovements.length === 0 ? (
          <div className="bg-white p-6 rounded-lg shadow-md text-center dark:bg-gray-800">
            <p className="text-gray-600 text-lg dark:text-gray-300">Nenhuma movimentação de estoque encontrada com os filtros aplicados.</p>
            {canAddMovements && (
              <p className="text-gray-500 text-sm mt-2 dark:text-gray-400">Clique em "Nova Movimentação" para começar.</p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto bg-white rounded-lg shadow-md border border-gray-200 dark:bg-gray-800 dark:border-gray-700">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-700">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-300">Data/Hora</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-300">Produto</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden sm:table-cell dark:text-gray-300">SKU</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-300">Tipo</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-300">Quantidade</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider dark:text-gray-300">Estoque Atual</th>
                  {/* <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden md:table-cell">Notas</th> */}
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden lg:table-cell dark:text-gray-300">Responsável</th>
                  {/* Optional: Add Lot Number, Expiration Date columns if needed */}
                  {/* <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden lg:table-cell">Lote</th> */}
                  {/* <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden lg:table-cell">Validade</th> */}
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden md:table-cell dark:text-gray-300">Referência da Operação</th> {/* NOVA COLUNA */}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200 dark:bg-gray-800 dark:divide-gray-700">
                {filteredMovements.map((movement) => {
                  const productInfo = productsMap.get(movement.productId);
                  const currentStock = productInfo ? productInfo.currentStock : 'N/A';
                  const unitOfMeasure = productInfo ? productInfo.unitOfMeasure : '';

                  return (
                    <tr key={movement.id} className="hover:bg-gray-50 transition-colors duration-150 dark:hover:bg-gray-700">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">
                        {movement.timestamp.toLocaleString('pt-BR')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-100">{movement.productName}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 hidden sm:table-cell dark:text-gray-300">{movement.productSku}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className={`px-2 border inline-flex text-xs leading-5 font-semibold rounded-full ${
                          movement.type === 'entrada'
                            ? 'bg-green-100 border-green-400 text-green-800 dark:bg-green-700 dark:border-green-500 dark:text-green-100'
                            : 'bg-red-100 border-red-400 text-red-800 dark:bg-red-700 dark:border-red-500 dark:text-red-100'
                        }`}>
                          {movement.reason} {/* Display the specific reason */}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">{movement.quantity}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">
                        {currentStock} {unitOfMeasure}
                      </td>
                      {/* <td className="px-6 py-4 whitespace-normal text-sm text-gray-500 hidden md:table-cell">{movement.notes || 'N/A'}</td> */}
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 hidden lg:table-cell dark:text-gray-300">{movement.responsibleUserName}</td>
                      {/* Optional: Display Lot Number, Expiration Date */}
                      {/* <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 hidden lg:table-cell">{movement.lotNumber || 'N/A'}</td> */}
                      {/* <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 hidden lg:table-cell">{movement.expirationDate ? movement.expirationDate.toDate().toLocaleDateString('pt-BR') : 'N/A'}</td> */}
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 hidden md:table-cell dark:text-gray-300">
                        {movement.operationReference || 'N/A'} {/* Display the new operationReference */}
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