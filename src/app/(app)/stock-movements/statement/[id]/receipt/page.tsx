// src/app/stock-movements/statement/[id]/receipt/page.tsx
'use client';

import { useEffect, useState, useCallback } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { db } from '@/lib/firebase';
import { doc, getDoc, Timestamp } from 'firebase/firestore';
import { Product, StockMovement } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useNotification } from '@/components/Notification';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MdPrint, MdKeyboardArrowLeft } from 'react-icons/md';
import * as React from 'react';
import { LoadingScreen } from '@/components/loading/LoadingScreen';

interface StockMovementReceiptPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default function StockMovementReceiptPage({ params }: StockMovementReceiptPageProps) {
  const unwrappedParams = React.use(params);
  const movementId = unwrappedParams.id;

  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { addNotification } = useNotification();

  const [movement, setMovement] = useState<StockMovement | null>(null);
  const [productDetails, setProductDetails] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchMovementAndProduct = async () => {
      if (!movementId) {
        setLoading(false);
        setError("ID da movimentação não fornecido.");
        return;
      }

      try {
        const movementRef = doc(db, 'stockMovements', movementId);
        const movementSnap = await getDoc(movementRef);

        if (!movementSnap.exists()) {
          setError("Movimentação de estoque não encontrada.");
          setLoading(false);
          addNotification("Movimentação não encontrada.", "error");
          return;
        }

        const data = movementSnap.data();
        let movementTimestamp: Date;
        if (data.timestamp instanceof Date) {
          movementTimestamp = data.timestamp;
        } else if (data.timestamp && typeof (data.timestamp as Timestamp).toDate === 'function') {
          movementTimestamp = (data.timestamp as Timestamp).toDate();
        } else {
          movementTimestamp = new Date();
        }

        const fetchedMovement: StockMovement = {
          id: movementSnap.id,
          productId: data.productId,
          productName: data.productName,
          productSku: data.productSku || 'N/A',
          type: data.type,
          quantity: data.quantity,
          timestamp: movementTimestamp,
          reason: data.reason || 'Não Informado',
          notes: data.notes || null,
          responsibleUser: data.responsibleUser,
          responsibleUserName: data.responsibleUserName || 'Usuário Desconhecido',
          lotNumber: data.lotNumber || undefined,
          expirationDate: data.expirationDate instanceof Timestamp ? data.expirationDate : undefined,
          supplierName: data.supplierName || undefined,
          customerName: data.customerName || undefined,
          originLocation: data.originLocation || undefined,
          destinationLocation: data.destinationLocation || undefined,
          operationReference: data.operationReference || undefined, // Mapeando a referência da operação
        };
        setMovement(fetchedMovement);

        const productRef = doc(db, 'products', fetchedMovement.productId);
        const productSnap = await getDoc(productRef);

        if (productSnap.exists()) {
          setProductDetails({ id: productSnap.id, ...productSnap.data() } as Product);
        } else {
          console.warn("Produto associado à movimentação não encontrado:", fetchedMovement.productId);
          addNotification("Produto associado não encontrado ou excluído.", "warning");
        }

        setLoading(false);
      } catch (err: any) {
        console.error("Erro ao carregar comprovante:", err);
        setError(`Erro ao carregar comprovante: ${err.message || 'Erro desconhecido.'}`);
        setLoading(false);
        addNotification("Erro ao carregar comprovante. Tente novamente.", "error");
      }
    };

    fetchMovementAndProduct();
  }, [movementId, addNotification]);

  const handlePrint = useCallback(() => {
    // Esconde os botões e links antes de imprimir
    const elementsToHide = document.querySelectorAll('.no-print');
    elementsToHide.forEach(el => (el as HTMLElement).style.display = 'none');
    
    window.print();

    // Restaura os botões e links após a impressão (ou se a janela de impressão for fechada)
    elementsToHide.forEach(el => (el as HTMLElement).style.display = '');
  }, []);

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

  if (!movement) {
    return (
      <ProtectedRoute allowedRoles={allowedRoles}>
        <div className="min-h-screen bg-gray-100 p-8 flex items-center justify-center dark:bg-gray-950">
          <div className="bg-white p-6 rounded-lg shadow-md text-center dark:bg-gray-800">
            <h2 className="text-xl font-bold text-gray-800 mb-4 dark:text-gray-100">Movimentação Não Encontrada</h2>
            <p className="text-gray-600 mb-6 dark:text-gray-400">Não foi possível carregar os detalhes desta movimentação de estoque.</p>
            <Link href="/stock-movements/statement" className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600">
              Voltar para o Extrato
            </Link>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute allowedRoles={allowedRoles}>
      <div className="min-h-[100%] h-[auto] bg-gray-100 p-4 md:p-8 flex flex-col items-center dark:bg-gray-950 dark:text-gray-100">
        <div className="w-full max-w-2xl bg-white p-6 md:p-8 rounded-lg shadow-xl border border-gray-200 dark:bg-gray-900 dark:border-gray-700">
          <div className="no-print flex justify-between items-center mb-6">
            <Link href="/stock-movements/statement" className="text-gray-600 hover:text-gray-900 flex items-center dark:text-gray-400 dark:hover:text-gray-100">
              <MdKeyboardArrowLeft size={24} className="mr-1" /> Voltar ao Extrato
            </Link>
            <button
              onClick={handlePrint}
              className="py-2 px-4 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200 flex items-center space-x-2 dark:bg-blue-700 dark:hover:bg-blue-600 dark:focus:ring-blue-600"
            >
              <MdPrint size={20} />
              <span>Imprimir</span>
            </button>
          </div>

          <h1 className="text-3xl font-bold text-gray-900 text-center mb-6 border-b pb-4 dark:text-gray-100 dark:border-gray-700">Comprovante de Movimentação de Estoque</h1>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div className="bg-gray-50 p-4 rounded-md dark:bg-gray-800">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">ID da Movimentação:</p>
              <p className="text-lg font-semibold text-gray-900 break-all dark:text-gray-100">{movement.id}</p>
            </div>
            <div className="bg-gray-50 p-4 rounded-md dark:bg-gray-800">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Data e Hora:</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">{movement.timestamp.toLocaleString('pt-BR')}</p>
            </div>
          </div>

          <div className="bg-white p-4 rounded-md mb-6 border border-gray-200 dark:bg-gray-800 dark:border-gray-700">
            <h2 className="text-xl font-bold text-gray-800 mb-4 dark:text-gray-100">Detalhes do Produto</h2>
            <p className="mb-2"><strong className="text-gray-700 dark:text-gray-300">Nome:</strong> {movement.productName}</p>
            <p className="mb-2"><strong className="text-gray-700 dark:text-gray-300">SKU:</strong> {movement.productSku}</p>
            {movement.lotNumber && <p className="mb-2"><strong className="text-gray-700 dark:text-gray-300">Lote:</strong> {movement.lotNumber}</p>}
            {movement.expirationDate && (
              <p className="mb-2"><strong className="text-gray-700 dark:text-gray-300">Validade:</strong> {movement.expirationDate.toDate().toLocaleDateString('pt-BR')}</p>
            )}
            <p className="mb-2"><strong className="text-gray-700 dark:text-gray-300">Estoque Atual do Produto:</strong> {productDetails?.currentStock !== undefined ? `${productDetails.currentStock} ${productDetails.unitOfMeasure || 'un'}` : 'N/A'}</p>
          </div>

          <div className="bg-white p-4 rounded-md mb-6 border border-gray-200 dark:bg-gray-800 dark:border-gray-700">
            <h2 className="text-xl font-bold text-gray-800 mb-4 dark:text-gray-100">Informações da Movimentação</h2>
            <p className="mb-2"><strong className="text-gray-700 dark:text-gray-300">Tipo:</strong>
              <span className={`ml-2 px-3 py-1 rounded-full text-sm font-semibold ${
                movement.type === 'entrada'
                  ? 'bg-green-100 text-green-800 dark:bg-green-800 dark:text-green-100'
                  : 'bg-red-100 text-red-800 dark:bg-red-800 dark:text-red-100'
              }`}>
                {movement.type === 'entrada' ? 'Entrada' : 'Saída'}
              </span>
            </p>
            <p className="mb-2"><strong className="text-gray-700 dark:text-gray-300">Quantidade:</strong> {movement.quantity} {productDetails?.unitOfMeasure || 'un'}</p>
            <p className="mb-2"><strong className="text-gray-700 dark:text-gray-300">Motivo:</strong> {movement.reason || 'Não informado'}</p>
            {movement.operationReference && <p className="mb-2"><strong className="text-gray-700 dark:text-gray-300">Referência da Operação:</strong> {movement.operationReference}</p>} {/* NOVA LINHA */}
            {movement.notes && <p className="mb-2"><strong className="text-gray-700 dark:text-gray-300">Observações:</strong> {movement.notes}</p>}

            {/* Campos Condicionais */}
            {movement.supplierName && <p className="mb-2"><strong className="text-gray-700 dark:text-gray-300">Fornecedor:</strong> {movement.supplierName}</p>}
            {movement.customerName && <p className="mb-2"><strong className="text-gray-700 dark:text-gray-300">Cliente/Pedido:</strong> {movement.customerName}</p>}
            {(movement.originLocation || movement.destinationLocation) && (
              <p className="mb-2">
                <strong className="text-gray-700 dark:text-gray-300">Local de Origem/Destino:</strong>
                {movement.originLocation && movement.destinationLocation
                  ? `${movement.originLocation} -> ${movement.destinationLocation}`
                  : movement.originLocation || movement.destinationLocation}
              </p>
            )}
          </div>

          <div className="bg-white p-4 rounded-md border border-gray-200 dark:bg-gray-800 dark:border-gray-700">
            <h2 className="text-xl font-bold text-gray-800 mb-4 dark:text-gray-100">Dados do Responsável</h2>
            <p className="mb-2"><strong className="text-gray-700 dark:text-gray-300">Nome:</strong> {movement.responsibleUserName}</p>
            <p><strong className="text-gray-700 dark:text-gray-300">ID do Usuário:</strong> {movement.responsibleUser}</p>
          </div>

        </div>
      </div>
    </ProtectedRoute>
  );
}
