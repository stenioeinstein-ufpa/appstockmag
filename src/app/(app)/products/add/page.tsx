// src/app/products/add/page.tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/ProtectedRoute';
import { db, storage } from '@/lib/firebase'; // Importa storage
import { collection, addDoc, Timestamp, query, where, getDocs } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'; // Importa funções de storage
import { Product } from '@/types';
import Link from 'next/link';
import { useNotification } from '@/components/Notification';
import { MdAdd, MdArrowBack, MdOutlineImageNotSupported, MdSave } from 'react-icons/md'; // Ícones
import { LoadingScreen } from '@/components/loading/LoadingScreen';

export default function AddProductPage() {
  const router = useRouter();
  const { addNotification } = useNotification();

  const [product, setProduct] = useState<Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'imageUrl' | 'pricePerUnit'>>({
    name: '',
    sku: '',
    currentStock: 0,
    minStockLevel: 0,
    unitOfMeasure: 'un',
    description: '',
    supplier: '',
    price: 0,
    location: '',
  });

  const [pricePerUnit, setPricePerUnit] = useState<number | ''>(''); // Estado separado para pricePerUnit
  const [imageFile, setImageFile] = useState<File | null>(null); // Estado para o arquivo de imagem
  const [loading, setLoading] = useState(false); // Indica o carregamento do formulário

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setProduct((prev) => ({
      ...prev,
      [name]: type === 'number' && value !== '' ? parseFloat(value) : value,
    }));
  };

  const handlePricePerUnitChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setPricePerUnit(value === '' ? '' : parseFloat(value));
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      // Validação básica do tamanho do arquivo (ex: 2MB)
      if (file.size > 2 * 1024 * 1024) {
        addNotification('A imagem é muito grande. Tamanho máximo: 2MB.', 'error');
        setImageFile(null);
        e.target.value = ''; // Limpa o input file
        return;
      }
      setImageFile(file);
    } else {
      setImageFile(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    // Validação de campos essenciais
    if (!product.name.trim()) {
      addNotification('O nome do produto é obrigatório.', 'error');
      setLoading(false); return;
    }
    if (!product.sku.trim()) {
      addNotification('O SKU do produto é obrigatório.', 'error');
      setLoading(false); return;
    }
    if (product.currentStock < 0 || isNaN(product.currentStock)) {
      addNotification('Estoque atual inválido. Não pode ser negativo.', 'error');
      setLoading(false); return;
    }
    if (product.minStockLevel < 0 || isNaN(product.minStockLevel)) {
      addNotification('Nível mínimo de estoque inválido. Não pode ser negativo.', 'error');
      setLoading(false); return;
    }
    if (product.price < 0 || isNaN(product.price)) {
      addNotification('Preço inválido. Não pode ser negativo.', 'error');
      setLoading(false); return;
    }
    if (pricePerUnit !== '' && (pricePerUnit < 0 || isNaN(pricePerUnit))) {
      addNotification('O preço por unidade não pode ser negativo.', 'error');
      setLoading(false); return;
    }

    try {
      // --- Validação de SKU Único ---
      const productsRef = collection(db, 'products');
      const q = query(productsRef, where('sku', '==', product.sku.trim()));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        addNotification(`O SKU "${product.sku.trim()}" já existe. Por favor, use um SKU único.`, 'error');
        setLoading(false);
        return;
      }
      // --- Fim da Validação de SKU Único ---

      let imageUrl = '';
      if (imageFile) {
        const storageRef = ref(storage, `products/${product.sku.trim()}-${Date.now()}-${imageFile.name}`);
        const uploadTask = await uploadBytes(storageRef, imageFile);
        imageUrl = await getDownloadURL(uploadTask.ref);
      }

      const productData: Product = {
        // id: '', // ID será gerado pelo Firestore, mas é necessário para o tipo Product
        ...product,
        pricePerUnit: pricePerUnit === '' ? undefined : pricePerUnit, // Define undefined se vazio
        imageUrl: imageUrl,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      } as Product; // Assegura que o tipo final é Product

      await addDoc(collection(db, 'products'), productData);
      addNotification('Produto adicionado com sucesso!', 'success');

      // Limpa o formulário
      setProduct({
        name: '', sku: '', currentStock: 0, minStockLevel: 0, unitOfMeasure: 'un',
        description: '', supplier: '', price: 0, location: '',
      });
      setPricePerUnit(''); // Limpa o preço por unidade
      setImageFile(null); // Limpa o arquivo de imagem

      router.push('/products'); // Redireciona para a lista de produtos
    } catch (err: any) {
      console.error("Erro ao adicionar produto:", err);
      addNotification('Erro ao adicionar produto. Por favor, tente novamente.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={['admin', 'estoquista', 'granadmin']}>
      <div className="min-h-screen bg-gray-100 dark:bg-gray-950 p-4 sm:p-6 md:p-8">
        <div className="max-w-4xl mx-auto bg-white dark:bg-gray-900 rounded-lg shadow-xl p-6 sm:p-8 border border-gray-200 dark:border-gray-700">
          {/* Cabeçalho da Página */}
          <div className="flex items-center mb-6">
            <Link href="/products" className="text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 mr-3 transition-colors duration-150" title="Voltar para Produtos">
              <MdArrowBack size={28} />
            </Link>
            <h1 className="text-2xl md:text-3xl text-gray-800 dark:text-white font-bold">
              Adicionar Novo Produto
            </h1>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Nome do Produto */}
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nome do Produto <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  value={product.name}
                  onChange={handleChange}
                  required
                  className="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm
                             bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 dark:border-gray-600"
                />
              </div>

              {/* SKU */}
              <div>
                <label htmlFor="sku" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">SKU <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  id="sku"
                  name="sku"
                  value={product.sku}
                  onChange={handleChange}
                  required
                  className="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm
                             bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 dark:border-gray-600"
                />
              </div>

              {/* Estoque Atual */}
              {/* <div>
                <label htmlFor="currentStock" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Estoque Atual <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  id="currentStock"
                  name="currentStock"
                  value={product.currentStock}
                  onChange={handleChange}
                  required
                  min="0"
                  className="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm
                             bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 dark:border-gray-600"
                />
              </div> */}

              {/* Nível Mínimo de Estoque */}
              <div>
                <label htmlFor="minStockLevel" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nível Mínimo de Estoque <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  id="minStockLevel"
                  name="minStockLevel"
                  value={product.minStockLevel}
                  onChange={handleChange}
                  required
                  min="0"
                  className="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm
                             bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 dark:border-gray-600"
                />
              </div>

              {/* Unidade de Medida */}
              <div>
                <label htmlFor="unitOfMeasure" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Unidade de Medida <span className="text-red-500">*</span></label>
                <select
                  id="unitOfMeasure"
                  name="unitOfMeasure"
                  value={product.unitOfMeasure}
                  onChange={handleChange}
                  required
                  className="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm
                             bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 dark:border-gray-600 appearance-none pr-8"
                >
                  <option value="un">Unidade (un)</option>
                  <option value="kg">Quilograma (kg)</option>
                  <option value="m">Metro (m)</option>
                  <option value="litros">Litros</option>
                  <option value="caixa">Caixa</option>
                  <option value="pacote">Pacote</option>
                  <option value="rolo">Rolo</option>
                </select>
              </div>

              {/* Fornecedor */}
              <div>
                <label htmlFor="supplier" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Fornecedor (Opcional)</label>
                <input
                  type="text"
                  id="supplier"
                  name="supplier"
                  value={product.supplier}
                  onChange={handleChange}
                  className="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm
                             bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 dark:border-gray-600"
                />
              </div>

              {/* Preço */}
              <div>
                <label htmlFor="price" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Preço <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  id="price"
                  name="price"
                  value={product.price}
                  onChange={handleChange}
                  required
                  min="0"
                  step="0.01"
                  className="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm
                             bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 dark:border-gray-600"
                />
              </div>

              {/* Preço por Unidade */}
              <div>
                <label htmlFor="pricePerUnit" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Preço por Unidade <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  id="pricePerUnit"
                  name="pricePerUnit"
                  value={pricePerUnit} // Usa o estado separado
                  onChange={handlePricePerUnitChange}
                  required
                  min="0"
                  step="0.01"
                  className="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm
                             bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 dark:border-gray-600"
                />
              </div>

              {/* Localização */}
              <div>
                <label htmlFor="location" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Localização (Opcional)</label>
                <input
                  type="text"
                  id="location"
                  name="location"
                  value={product.location}
                  onChange={handleChange}
                  className="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm
                             bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 dark:border-gray-600"
                />
              </div>

              {/* Descrição (ocupa duas colunas em telas maiores) */}
              <div className="md:col-span-2">
                <label htmlFor="description" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Descrição (Opcional)</label>
                <textarea
                  id="description"
                  name="description"
                  value={product.description}
                  onChange={handleChange}
                  rows={3}
                  className="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm
                             bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 dark:border-gray-600 resize-y"
                ></textarea>
              </div>

              {/* Imagem do Produto */}
              <div className="md:col-span-2">
                <label htmlFor="image" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Imagem do Produto (Opcional)</label>

                {imageFile ? (
                  <div className="mt-2 p-3 bg-blue-50 dark:bg-blue-900 rounded-md border border-blue-200 dark:border-blue-700 flex items-center space-x-4">
                    <p className="text-sm text-blue-800 dark:text-blue-200">Prévia da nova imagem:</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={URL.createObjectURL(imageFile)} alt="Nova Imagem Preview" className="w-24 h-24 object-cover rounded-md flex-shrink-0" />
                    <button
                      type="button"
                      onClick={() => {
                        setImageFile(null);
                        addNotification("Prévia da nova imagem removida.", 'info');
                      }}
                      className="inline-flex items-center text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200 text-sm font-medium transition-colors duration-150"
                      title="Remover nova imagem selecionada"
                    >
                      Remover Prévia
                    </button>
                  </div>
                ) : (
                  <div className="mt-2 p-3 bg-gray-50 dark:bg-gray-700 rounded-md border border-gray-200 dark:border-gray-600 flex items-center text-sm text-gray-500 dark:text-gray-400">
                    <MdOutlineImageNotSupported className="mr-2" size={20} /> Nenhuma imagem selecionada.
                  </div>
                )}

                <input
                  type="file"
                  id="image"
                  name="image"
                  accept="image/*"
                  disabled
                  onChange={handleImageChange}
                  className="mt-4 block w-full text-sm text-gray-500 dark:text-gray-400
                             file:mr-4 file:py-2 file:px-4
                             file:rounded-md file:border-0
                             file:text-sm file:font-semibold
                             file:bg-indigo-50 file:text-indigo-700
                             hover:file:bg-indigo-100 dark:file:bg-indigo-700 dark:file:text-indigo-100 dark:hover:file:bg-indigo-600"
                />
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Selecione uma imagem para o produto (máx. 2MB).
                </p>
              </div>
            </div>

            {/* Botões de Ação */}
            <div className="mt-8 flex justify-end space-x-4">
              <button
                type="button"

                onClick={() => router.push('/products')}
                className="py-2 px-6 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm text-sm font-medium
                           text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500
                           dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600 dark:focus:ring-gray-500 transition-colors duration-200"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="py-2 px-6 border border-transparent rounded-md shadow-sm text-sm font-medium
                           text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500
                           disabled:opacity-50 disabled:cursor-not-allowed
                           dark:bg-indigo-700 dark:hover:bg-indigo-800 dark:focus:ring-indigo-600 dark:disabled:bg-indigo-900 transition-colors duration-200"
              >
                {loading ? (
                  <span className="flex items-center justify-center">
                                <LoadingScreen type='data' message="Carregando" />
                     Adicionando...
                  </span>
                ) : (
                  <span className="flex items-center justify-center">
                    <MdAdd className="mr-2" size={20} /> Adicionar Produto
                  </span>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </ProtectedRoute>
  );
}
