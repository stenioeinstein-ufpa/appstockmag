// src/app/stock-movements/add/page.tsx
'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, Timestamp, getDoc, doc, runTransaction, where, getDocs, setDoc } from 'firebase/firestore';
import { Product, StockMovement } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useNotification } from '@/components/Notification';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { MdAdd, MdSave, MdCancel, MdSearch, MdRemove } from 'react-icons/md';
import { LoadingScreen } from '@/components/loading/LoadingScreen';

// Definindo motivos pré-configurados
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

// Tipo para um item de produto dentro da movimentação (agora para múltiplos itens)
interface MovementProductItem {
  tempId: string; // ID temporário para React keys
  productId: string;
  quantity: number | '';
  lotNumber?: string;
  expirationDate?: string;
}

export default function AddStockMovementPage() {
  const router = useRouter();
  const { user, role, loading: authLoading } = useAuth();
  const { addNotification } = useNotification();
  const searchParams = useSearchParams();

  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // States para os campos do formulário (agora para movimentações com múltiplos itens)
  const [movementType, setMovementType] = useState<'entrada' | 'saida'>('entrada');
  const [reason, setReason] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [supplierName, setSupplierName] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [originLocation, setOriginLocation] = useState<string>('');
  const [destinationLocation, setDestinationLocation] = useState<string>('');
  const [operationReference, setOperationReference] = useState<string>('');
  const [movementDate, setMovementDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [movementTime, setMovementTime] = useState<string>(new Date().toTimeString().split(' ')[0].substring(0, 5));

  // Estado para gerenciar múltiplos produtos na movimentação
  const [movementProductItems, setMovementProductItems] = useState<MovementProductItem[]>([
    { tempId: Date.now().toString(), productId: '', quantity: '' }
  ]);

  // Mapeia produtos por ID para acesso rápido (otimização de performance)
  const productsMap = useMemo(() => {
    return allProducts.reduce((acc, product) => {
      acc[product.id] = product;
      return acc;
    }, {} as { [key: string]: Product });
  }, [allProducts]);

  // Carrega a lista de produtos do Firestore ao montar o componente
  useEffect(() => {
    const productsQuery = query(collection(db, 'products'), orderBy('name'));
    const unsubscribe = onSnapshot(productsQuery, (snapshot) => {
      const productsList: Product[] = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Product[];
      setAllProducts(productsList);
      setLoadingProducts(false);
    }, (err) => {
      console.error("Erro ao buscar produtos:", err);
      setError("Erro ao carregar lista de produtos.");
      setLoadingProducts(false);
    });
    return () => unsubscribe();
  }, []);

  // NOVO: useEffect para lidar com pré-preenchimento de query parameters (do relatório de missão)
  useEffect(() => {
    const unusedItemsParam = searchParams.get('unusedItems');
    const missionReportIdParam = searchParams.get('missionReportId');

    if (unusedItemsParam) {
      try {
        const parsedItems: { productId: string; quantity: number; productName?: string; sku?: string; unit?: string; }[] = JSON.parse(decodeURIComponent(unusedItemsParam));
        if (parsedItems.length > 0) {
          const prefilledItems: MovementProductItem[] = parsedItems.map(item => ({
            tempId: Date.now().toString() + Math.random().toString(36).substring(2, 9),
            productId: item.productId || '',
            quantity: typeof item.quantity === 'number' && item.quantity > 0 ? item.quantity : '',
            lotNumber: '',
            expirationDate: '',
          }));
          setMovementProductItems(prefilledItems);
          setMovementType('entrada'); // Força o tipo de movimentação para 'entrada'
          setReason('Retorno de Missão'); // Define o motivo como "Retorno de Missão"
          
          if (missionReportIdParam) {
            setOperationReference(missionReportIdParam);
            setNotes(`Itens retornados do Relatório de Missão ID: ${missionReportIdParam}`);
          }
          addNotification('Formulário pré-preenchido com itens não utilizados do relatório de missão.', 'info');
        }
      } catch (e) {
        console.error("Erro ao parsear unusedItems do URL:", e);
        addNotification("Erro ao carregar dados do relatório de missão. Por favor, preencha manualmente.", 'error');
      }
    }
  }, [searchParams, addNotification]);

  // useEffect para resetar campos condicionais e motivo ao alterar o tipo de movimentação
  useEffect(() => {
    const isPrefilledByMissionReport = movementType === 'entrada' && reason === 'Retorno de Missão';

    if (!isPrefilledByMissionReport) {
      setReason('');
      setSupplierName('');
      setCustomerName('');
      setOriginLocation('');
      setDestinationLocation('');
      setOperationReference('');
      setMovementProductItems([
        { tempId: Date.now().toString() + Math.random().toString(36).substring(2, 11), productId: '', quantity: '' }
      ]);
    }
  }, [movementType]);


  // Handler para adicionar um novo item de produto vazio à lista
  const handleAddProductItem = useCallback(() => {
    setMovementProductItems(prevItems => [
      ...prevItems,
      { tempId: Date.now().toString() + Math.random().toString(36).substring(2, 11), productId: '', quantity: '' }
    ]);
  }, []);

  // Handler para remover um item de produto específico da lista
  const handleRemoveProductItem = useCallback((tempIdToRemove: string) => {
    setMovementProductItems(prevItems => prevItems.filter(item => item.tempId !== tempIdToRemove));
  }, []);

  // Handler para atualizar as propriedades de um item de produto específico na lista
  const handleProductItemChange = useCallback((
    tempId: string,
    field: keyof MovementProductItem,
    value: string | number
  ) => {
    setMovementProductItems(prevItems => prevItems.map(item => {
      if (item.tempId === tempId) {
        const updatedItem = { ...item, [field]: value };
        return updatedItem;
      }
      return item;
    }));
  }, [productsMap]);


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    if (!user || !user.uid) { // Removido user.displayName daqui para lidar com o fallback
      addNotification("Usuário não autenticado. Por favor, faça login novamente.", "error");
      setSubmitting(false);
      return;
    }

    // Usar um nome de usuário padrão se displayName for null
    const responsibleUserName = user.displayName || user.email || 'Usuário Desconhecido';

    if (!reason) {
      addNotification('Por favor, selecione o motivo da movimentação.', 'error');
      setSubmitting(false);
      return;
    }

    if (movementProductItems.length === 0) {
      addNotification('Por favor, adicione pelo menos um produto à movimentação.', 'error');
      setSubmitting(false);
      return;
    }

    // --- PRÉ-VALIDAÇÃO DE CADA ITEM E COLETA DE DADOS PARA A TRANSAÇÃO ---
    const movementsToProcess: {
      productId: string;
      productData: Product;
      quantity: number;
      lotNumber?: string;
      expirationDate?: Timestamp;
      newStock: number;
    }[] = [];

    for (const item of movementProductItems) {
      if (!item.productId) {
        addNotification('Por favor, selecione um produto para todos os itens adicionados.', 'error');
        setSubmitting(false);
        return;
      }
      if (!item.quantity || item.quantity <= 0) {
        addNotification(`A quantidade para o produto "${productsMap[item.productId]?.name || 'desconhecido'}" deve ser positiva.`, 'error');
        setSubmitting(false);
        return;
      }
      const productData = productsMap[item.productId];
      if (!productData) {
        addNotification(`Produto com ID ${item.productId} não encontrado. Por favor, recarregue a página.`, 'error');
        setSubmitting(false);
        return;
      }

      const quantityNum = item.quantity as number;
      // Note: newStock calculado aqui é uma estimativa antes da transação.
      // O valor final será recalculado dentro da transação para garantir atomicidade.
      const newStock = movementType === 'entrada'
        ? productData.currentStock + quantityNum
        : productData.currentStock - quantityNum;

      if (movementType === 'saida' && newStock < 0) {
        addNotification(`Quantidade de saída (${quantityNum}) excede o estoque atual (${productData.currentStock}) de ${productData.name}.`, 'error');
        setSubmitting(false);
        return;
      }

      let expirationTimestamp: Timestamp | undefined;
      if (item.expirationDate) {
        try {
          const date = new Date(item.expirationDate);
          if (isNaN(date.getTime())) {
            addNotification('Data de validade inválida.', 'error');
            setSubmitting(false);
            return;
          }
          expirationTimestamp = Timestamp.fromDate(date);
          if (movementType === 'entrada' && date < new Date() && date.toDateString() !== new Date().toDateString()) {
            addNotification('Data de validade não pode ser no passado para entradas de produtos.', 'warning');
          }
        } catch {
          addNotification('Formato de data de validade inválido.', 'error');
          setSubmitting(false);
          return;
        }
      }

      movementsToProcess.push({
        productId: item.productId,
        productData: productData,
        quantity: quantityNum,
        lotNumber: item.lotNumber,
        expirationDate: expirationTimestamp,
        newStock: newStock, // Este newStock é apenas para validação preliminar
      });
    }

    // Validação de campos condicionais de nível superior (motivo específico)
    if (reason === 'Compra' && !supplierName.trim()) {
      addNotification('Nome do Fornecedor é obrigatório para o motivo "Compra".', 'error');
      setSubmitting(false); return;
    }
    if (reason === 'Venda' && !customerName.trim()) {
      addNotification('Nome do Cliente / ID do Pedido é obrigatório para o motivo "Venda".', 'error');
      setSubmitting(false); return;
    }
    if (reason === 'Missão' && !destinationLocation.trim()) {
      addNotification('Local de Destino é obrigatório para o motivo "Missão".', 'error');
      setSubmitting(false); return;
    }
    if ((reason === 'Transferência (Entrada)' || reason === 'Transferência (Saída)')) {
      if (!originLocation.trim()) {
        addNotification('Local de Origem é obrigatório para transferências.', 'error');
        setSubmitting(false); return;
      }
      if (!destinationLocation.trim()) {
        addNotification('Local de Destino é obrigatório para transferências.', 'error');
        setSubmitting(false); return;
      }
    }

    // Validação para "Devolução Cliente" ou "Retorno de Missão" (entrada)
    const isReturnOrDevolution = movementType === 'entrada' && (reason === 'Devolução Cliente' || reason === 'Retorno de Missão');
    if (isReturnOrDevolution) {
        if (!operationReference.trim()) {
            addNotification('O campo "Referência da Operação" é obrigatório para Devolução de Cliente ou Retorno de Missão.', 'error');
            setSubmitting(false);
            return;
        }

        // Verifica cada item para garantir que haja uma saída correspondente com a referência
        for (const item of movementsToProcess) {
            const exitQuery = query(
                collection(db, 'stockMovements'),
                where('productId', '==', item.productId),
                where('type', '==', 'saida'),
                where('reason', 'in', ['Venda', 'Transferência (Saída)', 'Missão']),
                where('operationReference', '==', operationReference)
            );
            const querySnapshot = await getDocs(exitQuery);
            if (querySnapshot.empty) {
                addNotification(`Nenhuma saída (Venda, Transferência ou Missão) encontrada para o produto "${item.productData.name}" com a referência "${operationReference}".`, 'error');
                setSubmitting(false);
                return;
            }
        }
    }

    // Validação de data e hora da movimentação
    const movementDateTime = new Date(`${movementDate}T${movementTime}:00`);
    if (isNaN(movementDateTime.getTime())) {
      addNotification('Data ou hora da movimentação inválida.', 'error');
      setSubmitting(false);
      return;
    }
    const movementTimestamp = Timestamp.fromDate(movementDateTime);

    try {
      // --- FASE DE TRANSAÇÃO (LEITURAS PRIMEIRO, DEPOIS ESCRITAS) ---
      await runTransaction(db, async (transaction) => {
        const productRefsAndStocks: { [key: string]: { ref: any, currentStock: number } } = {};

        // Fase 1: Realizar TODAS as leituras (get) primeiro
        for (const item of movementsToProcess) {
          const productRef = doc(db, 'products', item.productId);
          const productDoc = await transaction.get(productRef);
          if (!productDoc.exists()) {
              // Deve ser capturado pela validação pré-transação, mas é um bom fallback
              throw new Error(`Produto com ID ${item.productId} não encontrado no Firestore durante a transação!`);
          }
          productRefsAndStocks[item.productId] = { ref: productRef, currentStock: productDoc.data().currentStock };
        }

        // Fase 2: Realizar TODAS as escritas (update, set)
        for (const item of movementsToProcess) {
          const { ref: productRef, currentStock: initialStockInTransaction } = productRefsAndStocks[item.productId];
          
          let finalNewStock: number;
          if (movementType === 'entrada') {
            finalNewStock = initialStockInTransaction + item.quantity;
          } else {
            finalNewStock = initialStockInTransaction - item.quantity;
            if (finalNewStock < 0) {
              throw new Error(`Conflito de estoque para "${item.productData.name}". Operação cancelada.`);
            }
          }
          
          transaction.update(productRef, { currentStock: finalNewStock });

          let itemDetails: Record<string, any> = {};
          if (item.lotNumber) itemDetails.lotNumber = item.lotNumber;
          if (item.expirationDate) itemDetails.expirationDate = item.expirationDate;

          const newMovement: Omit<StockMovement, 'id' | 'timestamp'> & { timestamp: Timestamp } = {
            productId: item.productId,
            productName: item.productData.name,
            productSku: item.productData.sku,
            type: movementType,
            quantity: item.quantity,
            timestamp: movementTimestamp,
            reason: reason,
            notes: notes || null,
            responsibleUser: user.uid,
            responsibleUserName: responsibleUserName, // Usando a variável com fallback
            supplierName: (reason === 'Compra' && supplierName) ? supplierName : null,
            customerName: (reason === 'Venda' && customerName) ? customerName : null,
            originLocation: ((reason === 'Transferência (Entrada)' || reason === 'Transferência (Saída)') && originLocation) ? originLocation : null,
            destinationLocation: ((reason === 'Transferência (Entrada)' || reason === 'Transferência (Saída)' || reason === 'Missão') && destinationLocation) ? destinationLocation : null,
            missionReportId: reason === 'Retorno de Missão' ? searchParams.get('missionReportId') : null,
            operationReference: operationReference.trim() ? operationReference : null,
            ...itemDetails,
          };
          transaction.set(doc(collection(db, 'stockMovements')), newMovement);
        }
      });

      addNotification('Movimentação registrada e estoque atualizado com sucesso!', 'success');
      // Limpa o formulário após o sucesso
      setMovementProductItems([
        { tempId: Date.now().toString() + Math.random().toString(36).substring(2, 11), productId: '', quantity: '' }
      ]);
      setMovementType('entrada');
      setReason('');
      setNotes('');
      setSupplierName('');
      setCustomerName('');
      setOriginLocation('');
      setDestinationLocation('');
      setOperationReference('');
      setMovementDate(new Date().toISOString().split('T')[0]);
      setMovementTime(new Date().toTimeString().split(' ')[0].substring(0, 5));

    } catch (err: any) {
      console.error("Erro na transação de estoque:", err);
      const message = err.message.includes('Conflito de estoque')
        ? err.message
        : err.message || 'Erro ao registrar movimentação de estoque. Tente novamente.';
      addNotification(message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const allowedRoles = ['admin', 'estoquista', 'granadmin'];

  if (authLoading || loadingProducts) {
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

  // Determina se o campo operationReference é obrigatório ou visível
  const isOperationReferenceRequired = movementType === 'entrada' && (reason === 'Devolução Cliente' || reason === 'Retorno de Missão');
  const isOperationReferenceVisible = isOperationReferenceRequired ||
    (movementType === 'saida' && (reason === 'Venda' || reason === 'Transferência (Saída)' || reason === 'Missão'));

  return (
    <ProtectedRoute allowedRoles={allowedRoles}>
      <div className="min-h-screen bg-gray-100 p-4 md:p-8 dark:bg-gray-950 dark:text-gray-100">
        <div className="flex justify-between items-center mb-6 flex-col sm:flex-row text-center sm:text-left">
          <h1 className="text-2xl md:text-3xl text-gray-800 font-bold mb-4 sm:mb-0 dark:text-gray-100">
            <Link href="/stock-movements/" className='mr-[8px] text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'>
              {`<`}
            </Link>
            Registrar Nova Movimentação
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow-md max-w-2xl mx-auto space-y-6 dark:bg-gray-900">
          {/* Tipo de Movimentação (Entrada/Saída) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2 dark:text-gray-300">Tipo de Movimentação <span className="text-red-500">*</span></label>
            <div className="flex space-x-4">
              <label className="inline-flex items-center">
                <input
                  type="radio"
                  name="movementType"
                  value="entrada"
                  checked={movementType === 'entrada'}
                  onChange={(e) => setMovementType(e.target.value as 'entrada' | 'saida')}
                  className="form-radio h-5 w-5 text-green-600 dark:text-green-500"
                  disabled={submitting}
                />
                <span className="ml-2 text-green-700 dark:text-green-400">Entrada</span>
              </label>
              <label className="inline-flex items-center">
                <input
                  type="radio"
                  name="movementType"
                  value="saida"
                  checked={movementType === 'saida'}
                  onChange={(e) => setMovementType(e.target.value as 'entrada' | 'saida')}
                  className="form-radio h-5 w-5 text-red-600 dark:text-red-500"
                  disabled={submitting}
                />
                <span className="ml-2 text-red-700 dark:text-red-400">Saída</span>
              </label>
            </div>
          </div>

          {/* Motivo da Movimentação */}
          <div>
            <label htmlFor="reason" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Motivo <span className="text-red-500">*</span></label>
            <select
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              required
              disabled={submitting}
            >
              <option value="" disabled>Selecione um motivo</option>
              {movementType === 'entrada' ? (
                movementReasons.entrada.map(r => <option key={r.value} value={r.value}>{r.label}</option>)
              ) : (
                movementReasons.saida.map(r => <option key={r.value} value={r.value}>{r.label}</option>)
              )}
            </select>
          </div>

          {/* Campo de Referência da Operação */}
          {isOperationReferenceVisible && (
            <div>
              <label htmlFor="operationReference" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Referência da Operação {isOperationReferenceRequired && <span className="text-red-500">*</span>}
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Ex: ID da Venda, Nome da Missão, Código de Devolução.
                </p>
              </label>
              <input
                type="text"
                id="operationReference"
                value={operationReference}
                onChange={(e) => setOperationReference(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                required={isOperationReferenceRequired}
                disabled={submitting}
              />
            </div>
          )}

          {/* Campos Condicionais baseados no Motivo (Nível Superior, aplicáveis a toda a movimentação) */}
          {reason === 'Compra' && (
            <div>
              <label htmlFor="supplierName" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Nome do Fornecedor</label>
              <input
                type="text"
                id="supplierName"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                disabled={submitting}
              />
            </div>
          )}

          {reason === 'Venda' && (
            <div>
              <label htmlFor="customerName" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Nome do Cliente / ID do Pedido</label>
              <input
                type="text"
                id="customerName"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                disabled={submitting}
              />
            </div>
          )}

          {(reason === 'Transferência (Entrada)' || reason === 'Transferência (Saída)' || reason === 'Missão') && (
            <>
              {reason !== 'Missão' && (
                <div>
                  <label htmlFor="originLocation" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Local de Origem</label>
                  <input
                    type="text"
                    id="originLocation"
                    value={originLocation}
                    onChange={(e) => setOriginLocation(e.target.value)}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                    disabled={submitting}
                  />
                </div>
              )}
              <div>
                <label htmlFor="destinationLocation" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Local de Destino</label>
                <input
                  type="text"
                  id="destinationLocation"
                  value={destinationLocation}
                  onChange={(e) => setDestinationLocation(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  disabled={submitting}
                />
              </div>
            </>
          )}

          {/* Seção para Adicionar Múltiplos Produtos */}
          <div className="border border-dashed border-gray-300 dark:border-gray-700 rounded-md p-4 space-y-4">
            <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-4">Itens da Movimentação <span className="text-red-500">*</span></h3>
            {movementProductItems.map((item, index) => (
              <div key={item.tempId} className="grid grid-cols-1 md:grid-cols-2 gap-4 border-b border-dashed border-gray-200 dark:border-gray-700 pb-4 last:border-b-0">
                {/* Seleção de Produto para o Item Atual */}
                <div>
                  <label htmlFor={`product-${item.tempId}`} className="block text-sm font-medium text-gray-700 dark:text-gray-300">Produto {index + 1}</label>
                  <select
                    id={`product-${item.tempId}`}
                    value={item.productId}
                    onChange={(e) => handleProductItemChange(item.tempId, 'productId', e.target.value)}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                    required
                    disabled={submitting}
                  >
                    <option value="" disabled>Selecione um produto</option>
                    {allProducts.map(product => (
                      <option key={product.id} value={product.id}>
                        {product.name} (SKU: {product.sku}) - Estoque: {product.currentStock} {product.unitOfMeasure}
                      </option>
                    ))}
                  </select>
                  {item.productId && productsMap[item.productId] && (
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Estoque Atual: {productsMap[item.productId].currentStock} {productsMap[item.productId].unitOfMeasure}
                    </p>
                  )}
                </div>
                {/* Quantidade para o Item Atual */}
                <div>
                  <label htmlFor={`quantity-${item.tempId}`} className="block text-sm font-medium text-gray-700 dark:text-gray-300">Quantidade {index + 1}</label>
                  <input
                    type="number"
                    id={`quantity-${item.tempId}`}
                    value={item.quantity}
                    onChange={(e) => handleProductItemChange(item.tempId, 'quantity', parseFloat(e.target.value) || '')}
                    min="1"
                    step="any"
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                    required
                    disabled={submitting}
                  />
                </div>
                {/* Campos de Lote e Validade por item (visíveis apenas para ENTRADA) */}
                {movementType === 'entrada' && (
                  <>
                    <div>
                      <label htmlFor={`lotNumber-${item.tempId}`} className="block text-sm font-medium text-gray-700 dark:text-gray-300">Lote (Opcional)</label>
                      <input
                        type="text"
                        id={`lotNumber-${item.tempId}`}
                        value={item.lotNumber || ''}
                        onChange={(e) => handleProductItemChange(item.tempId, 'lotNumber', e.target.value)}
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                        disabled={submitting}
                      />
                    </div>
                    <div>
                      <label htmlFor={`expirationDate-${item.tempId}`} className="block text-sm font-medium text-gray-700 dark:text-gray-300">Validade (Opcional)</label>
                      <input
                        type="date"
                        id={`expirationDate-${item.tempId}`}
                        value={item.expirationDate || ''}
                        onChange={(e) => handleProductItemChange(item.tempId, 'expirationDate', e.target.value)}
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                        disabled={submitting}
                      />
                    </div>
                  </>
                )}
                {/* Botão de Remover Item */}
                <div className="md:col-span-2 flex justify-end">
                  {movementProductItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveProductItem(item.tempId)}
                      className="text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200 flex items-center text-sm font-medium transition-colors duration-150"
                      disabled={submitting}
                    >
                      <MdRemove className="mr-1" size={18} /> Remover Item
                    </button>
                  )}
                </div>
              </div>
            ))}
            {/* Botão para Adicionar Outro Produto */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleAddProductItem}
                className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors duration-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
                disabled={submitting}
              >
                <MdAdd className="mr-2" size={20} /> Adicionar Outro Produto
              </button>
            </div>
          </div>

          {/* Notas/Observações */}
          <div>
            <label htmlFor="notes" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Notas/Observações (Opcional)</label>
            <textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white resize-y"
              disabled={submitting}
            ></textarea>
          </div>

          {/* Data e Hora da Movimentação */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="movementDate" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Data da Movimentação</label>
              <input
                type="date"
                id="movementDate"
                value={movementDate}
                onChange={(e) => setMovementDate(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                disabled={submitting}
              />
            </div>
            <div>
              <label htmlFor="movementTime" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Hora da Movimentação</label>
              <input
                type="time"
                id="movementTime"
                value={movementTime}
                onChange={(e) => setMovementTime(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                disabled={submitting}
              />
            </div>
          </div>

          {/* Botões de Ação */}
          <div className="flex justify-end space-x-4">
            <button
              type="button"
              onClick={() => router.push('/stock-movements/statement')}
              className="flex items-center px-6 py-3 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
              disabled={submitting}
            >
              <MdCancel className="mr-2" size={20} /> Cancelar
            </button>
            <button
              type="submit"
              className="flex items-center px-6 py-3 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 dark:bg-indigo-700 dark:hover:bg-indigo-600"
              disabled={submitting}
            >
              <MdSave className="mr-2" size={20} /> {submitting ? 'Registrando...' : 'Registrar Movimentação'}
            </button>
          </div>
        </form>
      </div>
    </ProtectedRoute>
  );
}
