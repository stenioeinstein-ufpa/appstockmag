// src/app/mission-reports/create/page.tsx

'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/ProtectedRoute';
import { db } from '@/lib/firebase';
import { collection, addDoc, getDocs, Timestamp } from 'firebase/firestore';
import { Product, MissionReport, MissionReportItem } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useNotification } from '@/components/Notification';
import Link from 'next/link';
import { MdAdd, MdRemove, MdArrowBack } from 'react-icons/md'; // Importando ícones
import { LoadingScreen } from '@/components/loading/LoadingScreen';

export default function CreateMissionReportPage() {
  const { user } = useAuth();
  const router = useRouter();
  const { addNotification } = useNotification();

  // STATES FOR MISSION DETAILS
  const [missionName, setMissionName] = useState('');
  const [notes, setNotes] = useState('');
  const [missionDate, setMissionDate] = useState(''); // Format YYYY-MM-DD
  const [startTime, setStartTime] = useState('');     // Format HH:MM
  const [endTime, setEndTime] = useState('');         // Format HH:MM

  // STATES FOR PRODUCT LIST AND LOADING
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadingSubmit, setLoadingSubmit] = useState(false);

  // STATES FOR ITEMS USED/UNUSED IN MISSION
  const [usedItems, setUsedItems] = useState<MissionReportItem[]>([]);
  const [unusedItems, setUnusedItems] = useState<MissionReportItem[]>([]);

  // STATES FOR ADDING NEW ITEMS TO LISTS (Controlled Components)
  const [selectedProductIdForUsed, setSelectedProductIdForUsed] = useState('');
  const [usedQuantityInput, setUsedQuantityInput] = useState<number | ''>('');
  const [selectedProductIdForUnused, setSelectedProductIdForUnused] = useState('');
  const [unusedQuantityInput, setUnusedQuantityInput] = useState<number | ''>('');

  // STATES FOR VEHICLE DETAILS (now controlled by radio buttons)
  const [vehicleUsed, setVehicleUsed] = useState<boolean | null>(null); // null for undefined initial state, true/false for selection
  const [vehicleType, setVehicleType] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [initialMileage, setInitialMileage] = useState<number | ''>('');
  const [finalMileage, setFinalMileage] = useState<number | ''>('');

  // Fetch products from Firestore on component mount
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, 'products'));
        const productsList: Product[] = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as Product[];
        setProducts(productsList);
      } catch (err: any) {
        addNotification('Erro ao carregar lista de produtos. Tente novamente.', 'error');
        console.error("Error fetching products:", err);
      } finally {
        setLoadingProducts(false);
      }
    };
    fetchProducts();
  }, [addNotification]);

  // Helper function to add an item to a specific list (used or unused)
  const handleAddItem = (
    list: MissionReportItem[],
    setList: React.Dispatch<React.SetStateAction<MissionReportItem[]>>,
    productId: string,
    quantity: number
  ) => {
    if (!productId) {
      addNotification('Por favor, selecione um produto.', 'error');
      return;
    }
    if (quantity <= 0 || isNaN(quantity)) {
      addNotification('A quantidade deve ser um número maior que zero.', 'error');
      return;
    }

    const product = products.find(p => p.id === productId);
    if (!product) {
      addNotification('Produto selecionado não encontrado.', 'error');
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
    addNotification(`${product.name} adicionado com sucesso!`, 'success');
  };

  // Helper function to remove an item from a specific list
  const handleRemoveItem = (
    list: MissionReportItem[],
    setList: React.Dispatch<React.SetStateAction<MissionReportItem[]>>,
    productId: string
  ) => {
    setList(list.filter(item => item.productId !== productId));
    addNotification('Item removido do relatório.', 'info');
  };

  // Handles the form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      addNotification('Você precisa estar logado para enviar um relatório.', 'error');
      return;
    }

    // Basic Validations
    if (!missionName.trim()) {
      addNotification('O nome da missão é obrigatório.', 'error');
      return;
    }
    if (!missionDate || !startTime || !endTime) {
      addNotification('Por favor, preencha a data e os horários de início e fim da missão.', 'error');
      return;
    }
    if (usedItems.length === 0 && unusedItems.length === 0) {
      addNotification('Adicione pelo menos um item utilizado ou não utilizado ao relatório.', 'error');
      return;
    }
    if (!notes.trim()) {
      addNotification('As observações são obrigatórias.', 'error');
      return;
    }

    // Vehicle Usage Validation
    if (vehicleUsed === null) {
      addNotification('Por favor, selecione se um veículo foi utilizado na missão.', 'error');
      return;
    }

    // Vehicle Details Validation (only if vehicle was used)
    if (vehicleUsed) {
      if (!vehicleType.trim()) {
        addNotification('Informe qual carro foi usado (Tipo de Veículo é obrigatório).', 'error');
        return;
      }
      if (!vehiclePlate.trim()) {
        addNotification('Informe a placa do carro (Placa do Veículo é obrigatória).', 'error');
        return;
      }
      if (initialMileage === '' || isNaN(Number(initialMileage)) || Number(initialMileage) < 0) {
        addNotification('Informe uma quilometragem inicial válida (não pode ser vazia ou negativa).', 'error');
        return;
      }
      if (finalMileage === '' || isNaN(Number(finalMileage)) || Number(finalMileage) < 0) {
        addNotification('Informe uma quilometragem final válida (não pode ser vazia ou negativa).', 'error');
        return;
      }
      if (Number(finalMileage) < Number(initialMileage)) {
        addNotification('A quilometragem final não pode ser menor que a inicial.', 'error');
        return;
      }
    }

    setLoadingSubmit(true);

    try {
      // Combine date and time to create a full Date object, then convert to Firestore Timestamp
      const missionDateTimeStart = new Date(`${missionDate}T${startTime}:00`);

      // Base mission report object
      const newReport: MissionReport = {
        missionName,
        reporterId: user.uid,
        reporterName: user.displayName || user.email || 'Usuário Desconhecido',
        reporterEmail: user.email || 'N/A',
        missionDate: Timestamp.fromDate(missionDateTimeStart), // Save as Timestamp
        startTime,
        endTime,
        vehicleUsed: vehicleUsed, // Ensure it's explicitly true/false
        usedItems,
        unusedItems,
        notes: notes.trim(), // Ensure notes are trimmed
        status: 'pending', // Initial status is pending review
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      // Conditionally add vehicle fields only if a vehicle was used
      if (vehicleUsed) {
        newReport.vehicleType = vehicleType;
        newReport.vehiclePlate = vehiclePlate;
        newReport.initialMileage = Number(initialMileage);
        newReport.finalMileage = Number(finalMileage);
      }

      await addDoc(collection(db, 'missionReports'), newReport);
      addNotification('Relatório de missão enviado com sucesso e aguardando revisão!', 'success');
      router.push('/lv/sendings'); // Redirect to dashboard after successful submission
    } catch (err: any) {
      console.error("Error submitting mission report:", err);
      addNotification('Erro ao enviar relatório de missão. Por favor, tente novamente.', 'error');
    } finally {
      setLoadingSubmit(false);
    }
  };

  // Show loading spinner while products are being fetched
  if (loadingProducts) {
    return (
      <ProtectedRoute allowedRoles={['admin', 'tecnico', 'granadmin']}>
        <LoadingScreen type='data' message="Carregando" />

      </ProtectedRoute>
    );
  }

  // Tailwind CSS classes for consistent styling
  const inputClass = "mt-1 block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm dark:bg-gray-700 dark:text-white dark:placeholder-gray-400";
  const labelClass = "block text-sm font-medium text-gray-700 dark:text-gray-300";
  const sectionTitleClass = "text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100 mb-4 pb-2 border-b border-gray-200 dark:border-gray-700";
  const buttonClass = "w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition duration-150 ease-in-out";
  const removeButtonClass = "text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200 ml-4 p-1 rounded hover:bg-red-50 dark:hover:bg-red-900 transition-colors duration-150";

  return (
    <ProtectedRoute allowedRoles={['admin', 'tecnico', 'granadmin']}>
      <div className="min-h-screen bg-gray-100 dark:bg-gray-950 p-4 sm:p-6 md:p-8">
        <div className="max-w-4xl mx-auto">
          {/* Header Section */}
          <div className="flex items-center mb-6">
            <Link href="/dashboard" className="text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 mr-3 transition-colors duration-150" title="Voltar ao Dashboard">
              <MdArrowBack size={28} />
            </Link>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-800 dark:text-white">
              Criar Relatório de Missão
            </h1>
          </div>

          {/* Mission Report Form */}
          <form onSubmit={handleSubmit} className="bg-white dark:bg-gray-900 p-6 sm:p-8 rounded-lg shadow-xl space-y-8">

            {/* Mission Details Section */}
            <div>
              <h2 className={sectionTitleClass}>Detalhes da Missão</h2>
              <div className="space-y-4">
                <div>
                  <label htmlFor="missionName" className={labelClass}>Nome da Missão <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    id="missionName"
                    value={missionName}
                    onChange={(e) => setMissionName(e.target.value)}
                    className={inputClass}
                    placeholder="Ex: Instalação de Equipamento na Unidade X"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="missionDate" className={labelClass}>Data da Missão <span className="text-red-500">*</span></label>
                    <input
                      type="date"
                      id="missionDate"
                      value={missionDate}
                      onChange={(e) => setMissionDate(e.target.value)}
                      className={inputClass}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="startTime" className={labelClass}>Horário de Início <span className="text-red-500">*</span></label>
                    <input
                      type="time"
                      id="startTime"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className={inputClass}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="endTime" className={labelClass}>Horário Final <span className="text-red-500">*</span></label>
                    <input
                      type="time"
                      id="endTime"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className={inputClass}
                      required
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Vehicle Usage Section */}
            <div className="border border-gray-200 dark:border-gray-700 p-4 rounded-md">
              <h2 className={`${sectionTitleClass} !mb-2 !pb-0`}>Detalhes do Veículo <span className="text-red-500">*</span></h2>
              <p className="text-gray-500 dark:text-gray-400 text-sm mb-4">Selecione se um veículo foi utilizado na missão.</p>
              <div className="mb-4 flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-6">
                <label className="inline-flex items-center text-gray-700 dark:text-gray-300 cursor-pointer">
                  <input
                    type="radio"
                    name="vehicleUsedOption"
                    value="true"
                    checked={vehicleUsed === true}
                    onChange={() => {
                      setVehicleUsed(true);
                    }}
                    className="form-radio h-4 w-4 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="ml-2">Sim, foi usado veículo</span>
                </label>
                <label className="inline-flex items-center text-gray-700 dark:text-gray-300 cursor-pointer">
                  <input
                    type="radio"
                    name="vehicleUsedOption"
                    value="false"
                    checked={vehicleUsed === false}
                    onChange={() => {
                      setVehicleUsed(false);
                      // Clear vehicle fields if "No" is selected
                      setVehicleType('');
                      setVehiclePlate('');
                      setInitialMileage('');
                      setFinalMileage('');
                    }}
                    className="form-radio h-4 w-4 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="ml-2">Não, não foi usado veículo</span>
                </label>
              </div>

              {/* Warning message if no vehicle option is selected */}
              {vehicleUsed === null && (
                <p className="text-red-500 text-sm mb-4">Por favor, selecione se um veículo foi utilizado.</p>
              )}

              {/* Vehicle detail inputs, rendered only if `vehicleUsed` is true */}
              {vehicleUsed === true && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                  <div>
                    <label htmlFor="vehicleType" className={labelClass}>Tipo de Veículo <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      id="vehicleType"
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value)}
                      className={inputClass}
                      placeholder="Ex: Kombi, Fiorino"
                      required={vehicleUsed}
                    />
                  </div>
                  <div>
                    <label htmlFor="vehiclePlate" className={labelClass}>Placa do Veículo <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      id="vehiclePlate"
                      value={vehiclePlate}
                      onChange={(e) => setVehiclePlate(e.target.value)}
                      className={inputClass}
                      placeholder="Ex: ABC-1234"
                      required={vehicleUsed}
                    />
                  </div>
                  <div>
                    <label htmlFor="initialMileage" className={labelClass}>Quilometragem Inicial <span className="text-red-500">*</span></label>
                    <input
                      type="number"
                      id="initialMileage"
                      value={initialMileage}
                      onChange={(e) => setInitialMileage(parseFloat(e.target.value) || '')}
                      min="0"
                      className={inputClass}
                      required={vehicleUsed}
                    />
                  </div>
                  <div>
                    <label htmlFor="finalMileage" className={labelClass}>Quilometragem Final <span className="text-red-500">*</span></label>
                    <input
                      type="number"
                      id="finalMileage"
                      value={finalMileage}
                      onChange={(e) => setFinalMileage(parseFloat(e.target.value) || '')}
                      min="0"
                      className={inputClass}
                      required={vehicleUsed}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Notes Section */}
            <div>
              <label htmlFor="notes" className={labelClass}>Observações <span className="text-red-500">*</span></label>
              <textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={4}
                className={inputClass}
                placeholder="Detalhes sobre a missão, desafios, soluções, etc."
                required
              ></textarea>
            </div>

            {/* Used Items Section */}
            <div className="border border-gray-200 dark:border-gray-700 p-4 rounded-md">
              <h2 className={sectionTitleClass}>Itens Utilizados na Missão</h2>
              {usedItems.length === 0 ? (
                <p className="text-gray-500 dark:text-gray-400 mb-4">Nenhum item utilizado adicionado. Use a seção abaixo para adicionar.</p>
              ) : (
                <ul className="mb-4 space-y-2 max-h-60 overflow-y-auto pr-2">
                  {usedItems.map(item => (
                    <li key={item.productId} className="flex justify-between items-center bg-gray-50 dark:bg-gray-700 p-3 rounded-md shadow-sm text-gray-800 dark:text-gray-200">
                      <span>{item.productName} ({item.sku}) - <span className="font-semibold">{item.quantity} {item.unit}</span></span>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(usedItems, setUsedItems, item.productId)}
                        className={removeButtonClass}
                        title={`Remover ${item.productName}`}
                      >
                        <MdRemove size={20} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <h3 className="text-lg font-medium text-gray-700 dark:text-gray-300 mb-2">Adicionar Item Utilizado:</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <select
                  id="usedProductSelect"
                  value={selectedProductIdForUsed}
                  onChange={(e) => setSelectedProductIdForUsed(e.target.value)}
                  className={inputClass}
                >
                  <option value="" disabled>Selecione um produto</option>
                  {products.map(product => (
                    <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>
                  ))}
                </select>
                <input
                  type="number"
                  id="usedQuantity"
                  value={usedQuantityInput}
                  onChange={(e) => setUsedQuantityInput(parseFloat(e.target.value) || '')}
                  placeholder="Quantidade"
                  min="1"
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => {
                    handleAddItem(usedItems, setUsedItems, selectedProductIdForUsed, Number(usedQuantityInput));
                    setSelectedProductIdForUsed(""); // Reset select
                    setUsedQuantityInput("");     // Reset quantity input
                  }}
                  className={`${buttonClass} flex items-center justify-center`}
                  title="Adicionar item utilizado"
                >
                  <MdAdd className="mr-2" size={20} /> Adicionar
                </button>
              </div>
            </div>

            {/* Unused Items Section */}
            <div className="border border-gray-200 dark:border-gray-700 p-4 rounded-md">
              <h2 className={sectionTitleClass}>Itens Não Utilizados na Missão</h2>
              {unusedItems.length === 0 ? (
                <p className="text-gray-500 dark:text-gray-400 mb-4">Nenhum item não utilizado adicionado. Use a seção abaixo para adicionar.</p>
              ) : (
                <ul className="mb-4 space-y-2 max-h-60 overflow-y-auto pr-2">
                  {unusedItems.map(item => (
                    <li key={item.productId} className="flex justify-between items-center bg-gray-50 dark:bg-gray-700 p-3 rounded-md shadow-sm text-gray-800 dark:text-gray-200">
                      <span>{item.productName} ({item.sku}) - <span className="font-semibold">{item.quantity} {item.unit}</span></span>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(unusedItems, setUnusedItems, item.productId)}
                        className={removeButtonClass}
                        title={`Remover ${item.productName}`}
                      >
                        <MdRemove size={20} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <h3 className="text-lg font-medium text-gray-700 dark:text-gray-300 mb-2">Adicionar Item Não Utilizado:</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <select
                  id="unusedProductSelect"
                  value={selectedProductIdForUnused}
                  onChange={(e) => setSelectedProductIdForUnused(e.target.value)}
                  className={inputClass}
                >
                  <option value="" disabled>Selecione um produto</option>
                  {products.map(product => (
                    <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>
                  ))}
                </select>
                <input
                  type="number"
                  id="unusedQuantity"
                  value={unusedQuantityInput}
                  onChange={(e) => setUnusedQuantityInput(parseFloat(e.target.value) || '')}
                  placeholder="Quantidade"
                  min="1"
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => {
                    handleAddItem(unusedItems, setUnusedItems, selectedProductIdForUnused, Number(unusedQuantityInput));
                    setSelectedProductIdForUnused(""); // Reset select
                    setUnusedQuantityInput("");     // Reset quantity input
                  }}
                  className={`${buttonClass} flex items-center justify-center`}
                  title="Adicionar item não utilizado"
                >
                  <MdAdd className="mr-2" size={20} /> Adicionar
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loadingSubmit}
              className="w-full flex items-center justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-lg font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed transition duration-150 ease-in-out"
            >
              {loadingSubmit ? (
                <>
                  <LoadingScreen type='data' message="Carregando" /> Enviando Relatório...
                </>
              ) : (
                'Enviar Relatório de Missão'
              )}
            </button>
          </form>
        </div>
      </div>
    </ProtectedRoute>
  );
}
