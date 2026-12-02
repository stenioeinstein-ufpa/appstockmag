// src/app/sendings/[id]/edit/page.tsx
'use client';

import { useState, useEffect } from 'react'; // Removido React explícito, pois React.use não é usado aqui
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/ProtectedRoute';
import { db } from '@/lib/firebase';
import { doc, getDoc, updateDoc, collection, getDocs, Timestamp } from 'firebase/firestore';
import { Product, MissionReport, MissionReportItem } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useNotification } from '@/components/Notification';
import Link from 'next/link';
import { MdSave, MdCancel } from 'react-icons/md';

// Importa a constante globalmente
import { ONE_HOUR_IN_MS } from '@/utils/constants';
import * as React from 'react'; // Import React to use React.use()
import { LoadingScreen } from '@/components/loading/LoadingScreen';

// TEMPORARY WORKAROUND: Change params to be a Promise<any> to satisfy Next.js's internal type check
interface EditMissionReportPageProps {
  params: Promise<{
    id: string;
  }>; // Changed this line
}

export default function EditMissionReportPage({ params }: EditMissionReportPageProps) {
  const { user } = useAuth();
  const router = useRouter();
  const { addNotification } = useNotification();
  // Acessa o ID diretamente do objeto params
// Unwrap params using React.use()
  const unwrappedParams = React.use(params);
  const reportId = unwrappedParams.id; // Use the unwrapped params


  const [missionName, setMissionName] = useState('');
  const [notes, setNotes] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingSubmit, setLoadingSubmit] = useState(false);
  const [reportExists, setReportExists] = useState(false); // Novo estado para verificar se o relatório foi encontrado
  const [isEditable, setIsEditable] = useState(false); // Estado para controlar se o relatório ainda é editável

  const [usedItems, setUsedItems] = useState<MissionReportItem[]>([]);
  const [unusedItems, setUnusedItems] = useState<MissionReportItem[]>([]);

  const [missionDate, setMissionDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');

  const [vehicleUsed, setVehicleUsed] = useState<boolean | null>(null);
  const [vehicleType, setVehicleType] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [initialMileage, setInitialMileage] = useState<number | ''>('');
  const [finalMileage, setFinalMileage] = useState<number | ''>('');
  const [originalCreatedAt, setOriginalCreatedAt] = useState<number | null>(null); // Para armazenar o createdAt original

  useEffect(() => {
    const fetchData = async () => {
      // Agora, reportId já está disponível e é uma string, não sendo necessário verificar a Promise
      if (!user || !reportId) {
        setLoading(false);
        return;
      }

      try {
        // Fetch products
        const productsSnapshot = await getDocs(collection(db, 'products'));
        const productsList: Product[] = productsSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as Product[];
        setProducts(productsList);

        // Fetch mission report
        const reportRef = doc(db, 'missionReports', reportId);
        const reportSnap = await getDoc(reportRef);

        if (reportSnap.exists()) {
          // Obtém os dados brutos do Firestore
          const rawData = reportSnap.data();
          setReportExists(true);

          // Verificar se o usuário logado é o relator do relatório
          if (rawData.reporterId !== user.uid) {
            addNotification('Você não tem permissão para editar este relatório.', 'error');
            router.push('/sendings'); // Redireciona para a lista de relatórios do usuário
            return;
          }

          // Converte Timestamp para milissegundos para comparação e salva o original
          // Agora o check `instanceof Timestamp` é válido porque `rawData.createdAt` não é tipado como `number`
          const createdAtMillis = rawData.createdAt instanceof Timestamp ? rawData.createdAt.toMillis() : (typeof rawData.createdAt === 'number' ? rawData.createdAt : Date.now());
          setOriginalCreatedAt(createdAtMillis);

          // Lógica de edição: deve estar dentro de 1 hora E com status 'pending'
          const canEdit = (Date.now() - createdAtMillis <= ONE_HOUR_IN_MS) && (rawData.status === 'pending');
          
          setIsEditable(canEdit);

          if (!canEdit) {
            if (rawData.status !== 'pending') {
              addNotification(`Este relatório já foi ${rawData.status === 'approved' ? 'aprovado' : 'rejeitado'} e não pode ser editado.`, 'warning');
            } else {
              addNotification('O período de edição para este relatório expirou.', 'warning');
            }
          }

          setMissionName(rawData.missionName || '');
          setNotes(rawData.notes || '');

          // Converte Timestamp de volta para formato de data para o input HTML
          if (rawData.missionDate instanceof Timestamp) {
            setMissionDate(rawData.missionDate.toDate().toISOString().split('T')[0]);
          } else if (typeof rawData.missionDate === 'string') {
            setMissionDate(rawData.missionDate);
          } else {
            setMissionDate(''); // Fallback se não for Timestamp nem string (idealmente não deve acontecer)
          }

          setStartTime(rawData.startTime || '');
          setEndTime(rawData.endTime || '');

          setVehicleUsed(typeof rawData.vehicleUsed === 'boolean' ? rawData.vehicleUsed : null);
          setVehicleType(rawData.vehicleType || '');
          setVehiclePlate(rawData.vehiclePlate || '');
          setInitialMileage(typeof rawData.initialMileage === 'number' ? rawData.initialMileage : '');
          setFinalMileage(typeof rawData.finalMileage === 'number' ? rawData.finalMileage : '');

          setUsedItems(Array.isArray(rawData.usedItems) ? rawData.usedItems : []);
          setUnusedItems(Array.isArray(rawData.unusedItems) ? rawData.unusedItems : []);

        } else {
          addNotification('Relatório não encontrado.', 'error');
          router.push('/lv/sendings');
        }
      } catch (err: any) {
        // console.error("Erro ao carregar relatório para edição:", err);
        addNotification(`Erro ao carregar relatório: Detalhes desconhecidos.`, 'error');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user, reportId, router, addNotification]); // reportId é uma dependência, agora garantidamente string

  const handleAddItem = (
    list: MissionReportItem[],
    setList: React.Dispatch<React.SetStateAction<MissionReportItem[]>>,
    product: Product,
    quantity: number
  ) => {
    if (quantity <= 0) {
      addNotification('A quantidade deve ser maior que zero.', 'error');
      return;
    }
    const existingItemIndex = list.findIndex(item => item.productId === product.id);

    if (existingItemIndex > -1) {
      const updatedList = [...list];
      updatedList[existingItemIndex].quantity += quantity;
      setList(updatedList);
    } else {
      setList([
        ...list,
        {
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          quantity: quantity,
          unit: product.unitOfMeasure || 'unidades'
        }
      ]);
    }
    addNotification(`${product.name} adicionado!`, 'success');
  };

  const handleRemoveItem = (
    list: MissionReportItem[],
    setList: React.Dispatch<React.SetStateAction<MissionReportItem[]>>,
    productId: string
  ) => {
    setList(list.filter(item => item.productId !== productId));
    addNotification('Item removido.', 'info');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      addNotification('Usuário não autenticado. Por favor, faça login novamente.', 'error');
      return;
    }
    if (!reportId) { // reportId é garantidamente string por ser acessado diretamente de params
      addNotification('ID do relatório ausente para salvar.', 'error');
      return;
    }
    if (!isEditable) { // Validação final: impede o envio se não for mais editável
      addNotification('Não é possível salvar alterações. O período de edição expirou ou o relatório já foi revisado.', 'error');
      return;
    }

    if (!missionName.trim()) {
      addNotification('O nome da missão é obrigatório.', 'error');
      return;
    }
    if (!missionDate || !startTime || !endTime) {
      addNotification('Preencha a data e os horários de início e fim da missão.', 'error');
      return;
    }
    if (usedItems.length === 0 && unusedItems.length === 0) {
      addNotification('Adicione pelo menos um item usado ou não usado ao relatório.', 'error');
      return;
    }

    if (vehicleUsed === null) {
      addNotification('Por favor, selecione se um veículo foi utilizado na missão.', 'error');
      return;
    }

    if (vehicleUsed) {
      if (!vehicleType.trim()) {
        addNotification('Informe qual carro foi usado.', 'error');
        return;
      }
      if (!vehiclePlate.trim()) {
        addNotification('Informe a placa do carro.', 'error');
        return;
      }
      if (initialMileage === '' || isNaN(Number(initialMileage)) || Number(initialMileage) < 0) {
        addNotification('Informe uma quilometragem inicial válida.', 'error');
        return;
      }
      if (finalMileage === '' || isNaN(Number(finalMileage)) || Number(finalMileage) < 0) {
        addNotification('Informe uma quilometragem final válida.', 'error');
        return;
      }
      if (Number(finalMileage) < Number(initialMileage)) {
        addNotification('A quilometragem final não pode ser menor que a inicial.', 'error');
        return;
      }
    }

    setLoadingSubmit(true);

    try {
      const missionDateTimeStart = new Date(`${missionDate}T${startTime}:00`);

      const updatedReportData: Partial<MissionReport> = {
        missionName,
        missionDate: Timestamp.fromDate(missionDateTimeStart),
        startTime,
        endTime,
        vehicleUsed: vehicleUsed,
        usedItems,
        unusedItems,
        notes: notes.trim() || undefined,
        updatedAt: Date.now(), // Atualiza o timestamp de modificação
        // Não altere reporterId, reporterName, reporterEmail, createdAt, status
      };

      // Adiciona os campos de veículo APENAS se vehicleUsed for true
      if (vehicleUsed) {
        updatedReportData.vehicleType = vehicleType;
        updatedReportData.vehiclePlate = vehiclePlate;
        updatedReportData.initialMileage = Number(initialMileage);
        updatedReportData.finalMileage = Number(finalMileage);
      } else {
        // Se o veículo não for usado, garanta que os campos sejam removidos (null) ou não existam
        // Definir como `null` é seguro para limpar campos no Firestore
        updatedReportData.vehicleType = null;
        updatedReportData.vehiclePlate = null;
        updatedReportData.initialMileage = null;
        updatedReportData.finalMileage = null;
      }

      await updateDoc(doc(db, 'missionReports', reportId), updatedReportData);
      addNotification('Relatório de missão atualizado com sucesso!', 'success');
      router.push('/lv/sendings'); // Redireciona de volta para a lista de relatórios do usuário
    } catch (err: any) {
    //   console.error("Erro ao atualizar relatório de missão:", err);
      addNotification('Erro ao atualizar relatório de missão. Por favor, tente novamente.', 'error');
    } finally {
      setLoadingSubmit(false);
    }
  };

  if (loading) {
    return (
      <ProtectedRoute allowedRoles={['granadmin', 'admin', 'tecnico']}>
                    <LoadingScreen type='data' message="Carregando" />
        
      </ProtectedRoute>
    );
  }

  // Se o relatório não existe ou o usuário não tem permissão/tempo de edição
  if (!reportExists || !isEditable) {
    return (
      <ProtectedRoute allowedRoles={['granadmin', 'admin', 'tecnico']}>
        <div className="min-h-screen bg-gray-100 p-8 flex items-center justify-center">
          <div className="bg-white p-6 rounded-lg shadow-md text-center">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Acesso Negado ou Período de Edição Expirado</h2>
            <p className="text-gray-600 mb-6">
              Você não tem permissão para editar este relatório, o prazo de 1 hora para edição expirou ou o relatório já foi revisado.
            </p>
            <Link href="/lv/sendings" passHref legacyBehavior>
              <a className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700">
                Voltar para Meus Relatórios
              </a>
            </Link>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute allowedRoles={['admin', 'tecnico']}>
      <div className="min-h-[100%] h-[auto] dark:bg-[#0e0e0e] bg-gray-100 p-3 w-screen">
        <div className="flex justify-between items-center mb-6 flex-col sm:flex-row text-center sm:text-left">
          <h1 className="text-2xl md:text-3xl dark:text-white text-gray-800 font-bold mb-4 sm:mb-0">
            <Link href="/lv/sendings" className='mr-[8px]'>
              {`<`}
            </Link>
            Editar Relatório de Missão
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="dark:bg-[#000] bg-white p-8 rounded-lg shadow-md max-w-4xl mx-auto space-y-6">
          <div>
            <label htmlFor="missionName" className="block text-sm font-medium dark:text-gray-300 text-gray-700">Nome da Missão <span className="text-red-500">*</span></label>
            <input
              type="text"
              id="missionName"
              value={missionName}
              onChange={(e) => setMissionName(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
              required
              disabled={loadingSubmit || !isEditable}
            />
          </div>

          {/* INPUTS: Data e Horários da Missão */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="missionDate" className="block text-sm font-medium dark:text-gray-300 text-gray-700">Data da Missão <span className="text-red-500">*</span></label>
              <input
                type="date"
                id="missionDate"
                value={missionDate}
                onChange={(e) => setMissionDate(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                required
                disabled={loadingSubmit || !isEditable}
              />
            </div>
            <div>
              <label htmlFor="startTime" className="block text-sm font-medium dark:text-gray-300 text-gray-700">Horário de Início <span className="text-red-500">*</span></label>
              <input
                type="time"
                id="startTime"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                required
                disabled={loadingSubmit || !isEditable}
              />
            </div>
            <div>
              <label htmlFor="endTime" className="block text-sm font-medium dark:text-gray-300 text-gray-700">Horário Final <span className="text-red-500">*</span></label>
              <input
                type="time"
                id="endTime"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                required
                disabled={loadingSubmit || !isEditable}
              />
            </div>
          </div>

          {/* Seção de Uso de Veículo - AGORA COM RÁDIO BUTTONS */}
          <div className="border p-4 rounded-md">
            <h2 className="text-xl font-semibold mb-4">Detalhes do Veículo</h2>
            <div className="mb-4 flex space-x-4">
              <label className="inline-flex items-center dark:text-gray-300 text-gray-700">
                <input
                  type="radio"
                  name="vehicleUsedOption"
                  value="true"
                  checked={vehicleUsed === true}
                  onChange={() => {
                    setVehicleUsed(true);
                  }}
                  className="form-radio h-5 w-5 text-indigo-600"
                  disabled={loadingSubmit || !isEditable}
                />
                <span className="ml-2">Sim, foi usado veículo</span>
              </label>
              <label className="inline-flex items-center dark:text-gray-300 text-gray-700">
                <input
                  type="radio"
                  name="vehicleUsedOption"
                  value="false"
                  checked={vehicleUsed === false}
                  onChange={() => {
                    setVehicleUsed(false);
                    setVehicleType('');
                    setVehiclePlate('');
                    setInitialMileage('');
                    setFinalMileage('');
                  }}
                  className="form-radio h-5 w-5 text-indigo-600"
                  disabled={loadingSubmit || !isEditable}
                />
                <span className="ml-2">Não, não foi usado veículo</span>
              </label>
            </div>

            {vehicleUsed === null && (
              <p className="text-red-500 text-sm mb-4">Por favor, selecione se um veículo foi utilizado.</p>
            )}

            {vehicleUsed === true && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="vehicleType" className="block text-sm font-medium dark:text-gray-300 text-gray-700">Qual carro foi usado? <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    id="vehicleType"
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    required={vehicleUsed}
                    disabled={loadingSubmit || !isEditable}
                  />
                </div>
                <div>
                  <label htmlFor="vehiclePlate" className="block text-sm font-medium dark:text-gray-300 text-gray-700">Placa do Carro <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    id="vehiclePlate"
                    value={vehiclePlate}
                    onChange={(e) => setVehiclePlate(e.target.value)}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    required={vehicleUsed}
                    disabled={loadingSubmit || !isEditable}
                  />
                </div>
                <div>
                  <label htmlFor="initialMileage" className="block text-sm font-medium dark:text-gray-300 text-gray-700">Quilometragem Inicial <span className="text-red-500">*</span></label>
                  <input
                    type="number"
                    id="initialMileage"
                    value={initialMileage}
                    onChange={(e) => setInitialMileage(parseFloat(e.target.value) || '')}
                    min="0"
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    required={vehicleUsed}
                    disabled={loadingSubmit || !isEditable}
                  />
                </div>
                <div>
                  <label htmlFor="finalMileage" className="block text-sm font-medium dark:text-gray-300 text-gray-700">Quilometragem Final <span className="text-red-500">*</span></label>
                  <input
                    type="number"
                    id="finalMileage"
                    value={finalMileage}
                    onChange={(e) => setFinalMileage(parseFloat(e.target.value) || '')}
                    min="0"
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    required={vehicleUsed}
                    disabled={loadingSubmit || !isEditable}
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="notes" className="block text-sm font-medium dark:text-gray-300 text-gray-700">Observações</label>
            <textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
              disabled={loadingSubmit || !isEditable}
            ></textarea>
          </div>

          <div className="border p-4 rounded-md">
            <h2 className="text-xl font-semibold mb-4">Itens Utilizados na Missão</h2>
            {usedItems.length === 0 ? (
              <p className="text-gray-500 mb-4">Nenhum item adicionado. Use a lista abaixo para adicionar.</p>
            ) : (
              <ul className="mb-4 space-y-2">
                {usedItems.map(item => (
                  <li key={item.productId} className="flex justify-between items-center dark:bg-[#0a0a0a] bg-gray-50 p-2 rounded-md">
                    <span>{item.productName} ({item.sku}) - {item.quantity} {item.unit}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(usedItems, setUsedItems, item.productId)}
                      className="text-red-600 hover:text-red-900 ml-4"
                      disabled={loadingSubmit || !isEditable}
                    >
                      Remover
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <h3 className="text-lg font-medium mb-2">Adicionar Item Usado:</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <select
                id="usedProductSelect"
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                defaultValue=""
                disabled={loadingSubmit || !isEditable}
              >
                <option value="" disabled>Selecione um produto</option>
                {products.map(product => (
                  <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>
                ))}
              </select>
              <input
                type="number"
                id="usedQuantity"
                placeholder="Quantidade"
                min="1"
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                disabled={loadingSubmit || !isEditable}
              />
              <button
                type="button"
                onClick={() => {
                  const selectElement = document.getElementById('usedProductSelect') as HTMLSelectElement;
                  const quantityInput = document.getElementById('usedQuantity') as HTMLInputElement;
                  const selectedProductId = selectElement.value;
                  const quantity = parseInt(quantityInput.value);
                  const selectedProduct = products.find(p => p.id === selectedProductId);

                  if (selectedProduct && !isNaN(quantity)) {
                    handleAddItem(usedItems, setUsedItems, selectedProduct, quantity);
                    selectElement.value = "";
                    quantityInput.value = "";
                  } else {
                    addNotification('Selecione um produto e uma quantidade válida.', 'error');
                  }
                }}
                className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-green-500"
                disabled={loadingSubmit || !isEditable}
              >
                Adicionar
              </button>
            </div>
          </div>

          <div className="border p-4 rounded-md">
            <h2 className="text-xl font-semibold mb-4">Itens Não Utilizados na Missão</h2>
            {unusedItems.length === 0 ? (
              <p className="text-gray-500 mb-4">Nenhum item adicionado. Use a lista abaixo para adicionar.</p>
            ) : (
              <ul className="mb-4 space-y-2">
                {unusedItems.map(item => (
                  <li key={item.productId} className="flex justify-between items-center dark:bg-[#0a0a0a] bg-gray-50 p-2 rounded-md">
                    <span>{item.productName} ({item.sku}) - {item.quantity} {item.unit}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(unusedItems, setUnusedItems, item.productId)}
                      className="text-red-600 hover:text-red-900 ml-4"
                      disabled={loadingSubmit || !isEditable}
                    >
                      Remover
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <h3 className="text-lg font-medium mb-2">Adicionar Item Não Usado:</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <select
                id="unusedProductSelect"
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                defaultValue=""
                disabled={loadingSubmit || !isEditable}
              >
                <option value="" disabled>Selecione um produto</option>
                {products.map(product => (
                  <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>
                ))}
              </select>
              <input
                type="number"
                id="unusedQuantity"
                placeholder="Quantidade"
                min="1"
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                disabled={loadingSubmit || !isEditable}
              />
              <button
                type="button"
                onClick={() => {
                  const selectElement = document.getElementById('unusedProductSelect') as HTMLSelectElement;
                  const quantityInput = document.getElementById('unusedQuantity') as HTMLInputElement;
                  const selectedProductId = selectElement.value;
                  const quantity = parseInt(quantityInput.value);
                  const selectedProduct = products.find(p => p.id === selectedProductId);

                  if (selectedProduct && !isNaN(quantity)) {
                    handleAddItem(unusedItems, setUnusedItems, selectedProduct, quantity);
                    selectElement.value = "";
                    quantityInput.value = "";
                  } else {
                    addNotification('Selecione um produto e uma quantidade válida.', 'error');
                  }
                }}
                className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600  hover:bg-blue-700 focus:outline-none focus:ring-blue-500"
                disabled={loadingSubmit || !isEditable}
              >
                Adicionar
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loadingSubmit || !isEditable}
            className="w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-lg font-medium text-white bg-indigo-600 dark:hover:bg-blue-700 dark:bg-blue-600 dark:text-white hover:bg-indigo-700 focus:outline-none focus:ring-indigo-500 disabled:opacity-50"
          >
            <MdSave className="mr-2" size={20} />
            {loadingSubmit ? 'Salvando Alterações...' : 'Salvar Alterações'}
          </button>
        </form>
      </div>
    </ProtectedRoute>
  );
}