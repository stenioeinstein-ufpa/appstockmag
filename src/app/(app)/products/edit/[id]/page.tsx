// src/app/products/edit/[id]/page.tsx
'use client';

import { useEffect, useState, useCallback } from 'react'; // Adicionado useCallback
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/ProtectedRoute';
import { db, storage } from '@/lib/firebase';
import { doc, getDoc, updateDoc, Timestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { Product } from '@/types';
import Link from 'next/link';
import * as React from 'react'; // Import React to use React.use()
import { MdArrowBack, MdOutlineImageNotSupported, MdDeleteForever, MdSave } from 'react-icons/md'; // Novos ícones
import { LoadingScreen } from '@/components/loading/LoadingScreen';

// TEMPORARY WORKAROUND: Change params to be a Promise<any> to satisfy Next.js's internal type check
interface EditProductPageProps {
  params: Promise<{
    id: string;
  }>; // Changed this line
}

export default function EditProductPage({ params }: EditProductPageProps) {
  // Unwrap params using React.use()
  const unwrappedParams = React.use(params);
  const router = useRouter();
  const productId = unwrappedParams.id; // Use the unwrapped params

  const [product, setProduct] = useState<Product | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Função para buscar o produto
  const fetchProduct = useCallback(async () => {
    if (!productId) {
      setLoading(false);
      setError("ID do produto não fornecido.");
      return;
    }
    try {
      const productRef = doc(db, 'products', productId);
      const productSnap = await getDoc(productRef);

      if (productSnap.exists()) {
        const productData = productSnap.data();
        // Mapeamento robusto dos dados para a interface Product
        setProduct({
          id: productSnap.id,
          name: productData.name || '',
          sku: productData.sku || '',
          currentStock: productData.currentStock || 0,
          minStockLevel: productData.minStockLevel || 0,
          unitOfMeasure: productData.unitOfMeasure || 'un',
          description: productData.description || '',
          supplier: productData.supplier || '',
          price: productData.price || 0,
          pricePerUnit: productData.pricePerUnit || undefined, // undefined se não existir
          location: productData.location || '',
          imageUrl: productData.imageUrl || '',
          createdAt: productData.createdAt || Timestamp.now(),
          updatedAt: productData.updatedAt || Timestamp.now(),
        });
        setError(null); // Limpa erros anteriores
      } else {
        setError("Produto não encontrado.");
        router.push('/products'); // Redireciona se o produto não existir
      }
    } catch (err: unknown) {
      console.error("Erro ao buscar produto para edição:", err);
      const errorMessage = (err instanceof Error) ? err.message : 'Erro ao carregar produto. Verifique sua conexão ou tente novamente.';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, [productId, router]); // Dependências: productId e router

  useEffect(() => {
    fetchProduct();
  }, [fetchProduct]); // fetchProduct agora é uma dependência estável

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setProduct((prev) => {
      if (!prev) return null;
      let newValue: string | number | undefined = value;

      if (type === 'number') {
        newValue = value === '' ? undefined : parseFloat(value); // Define como undefined para campos numéricos vazios
        if (isNaN(newValue as number)) newValue = undefined; // Garante que NaN também seja undefined
      }

      return {
        ...prev,
        [name]: newValue,
      };
    });
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      // Validação básica do tamanho do arquivo (ex: 2MB)
      if (file.size > 2 * 1024 * 1024) {
        setError('A imagem é muito grande. Tamanho máximo: 2MB.');
        setImageFile(null);
        e.target.value = ''; // Limpa o input file
        return;
      }
      setError(null); // Limpa erro anterior
      setImageFile(file);
      // Ao selecionar uma nova imagem, limpamos a URL da imagem atual para mostrar o preview
      setProduct(prev => (prev ? { ...prev, imageUrl: '' } : null));
    } else {
      setImageFile(null);
      // Se o usuário desselecionar, volta a URL da imagem original se houver
      setProduct(prev => (prev && prev.imageUrl ? { ...prev, imageUrl: prev.imageUrl } : prev));
    }
  };

  const handleRemoveCurrentImage = () => {
    if (product) {
      setProduct({ ...product, imageUrl: '' }); // Remove a URL da imagem
      setImageFile(null); // Garante que nenhum novo arquivo esteja pendente
      setError(null); // Limpa erros
      setSuccess("Imagem atual removida. Salve para aplicar a alteração.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);

    if (!product || !productId) {
      setError('Dados do produto ausentes para salvar.');
      setSaving(false);
      return;
    }

    // Validação de campos obrigatórios e numéricos
    if (!product.name.trim()) {
      setError('O nome do produto é obrigatório.');
      setSaving(false); return;
    }
    if (!product.sku.trim()) {
      setError('O SKU do produto é obrigatório.');
      setSaving(false); return;
    }
    if (product.currentStock < 0 || isNaN(product.currentStock)) {
      setError('Estoque atual inválido. Não pode ser negativo.');
      setSaving(false); return;
    }
    if (product.minStockLevel < 0 || isNaN(product.minStockLevel)) {
      setError('Nível mínimo de estoque inválido. Não pode ser negativo.');
      setSaving(false); return;
    }
    if (product.price < 0 || isNaN(product.price)) {
      setError('Preço inválido. Não pode ser negativo.');
      setSaving(false); return;
    }
    if (product.pricePerUnit !== undefined && (product.pricePerUnit < 0 || isNaN(product.pricePerUnit))) {
      setError('O preço por unidade não pode ser negativo.');
      setSaving(false); return;
    }
    // Adicionar validação para unitOfMeasure, etc. se necessário.

    let updatedImageUrl = product.imageUrl;
    let oldImageUrl = product.imageUrl; // Guarda a URL da imagem antiga para exclusão

    try {
      // Cenário 1: Usuário removeu a imagem atual (imageUrl ficou vazio)
      if (oldImageUrl && !imageFile && product.imageUrl === '') {
        try {
          const oldImageRef = ref(storage, oldImageUrl);
          await deleteObject(oldImageRef);
          oldImageUrl = ''; // Marcar como excluída para não tentar novamente
        } catch (delErr: unknown) {
          if ((delErr as any)?.code !== 'storage/object-not-found') {
            console.warn("Não foi possível excluir a imagem antiga durante a remoção:", delErr);
            setError("Erro ao excluir imagem antiga. Pode ser necessário excluí-la manualmente.");
          }
        }
      }

      // Cenário 2: Usuário fez upload de uma nova imagem (substituindo a antiga ou adicionando)
      if (imageFile) {
        if (oldImageUrl && oldImageUrl.startsWith('https://firebasestorage.googleapis.com/')) {
          try {
            const oldImageRef = ref(storage, oldImageUrl);
            await deleteObject(oldImageRef);
          } catch (delErr: unknown) {
            if ((delErr as any)?.code !== 'storage/object-not-found') {
              console.warn("Não foi possível excluir a imagem antiga durante a substituição:", delErr);
            }
          }
        }

        // Constrói um caminho único para a nova imagem usando SKU e timestamp
        const storagePath = `products/${product.sku}-${Date.now()}-${imageFile.name}`;
        const storageRef = ref(storage, storagePath);
        const uploadTask = await uploadBytes(storageRef, imageFile);
        updatedImageUrl = await getDownloadURL(uploadTask.ref);
      }
      
      // Se não há novo arquivo e imageUrl foi setado para vazio pelo handleRemoveCurrentImage, mantém vazio
      // Se não há novo arquivo e imageUrl não foi alterado, mantém o que veio do produto
      if (!imageFile && product.imageUrl === '' && oldImageUrl) {
        updatedImageUrl = ''; // Confirma que a URL deve ser vazia se removida
      } else if (!imageFile && product.imageUrl !== '' && !oldImageUrl) {
        // Isso cobriria o caso em que não há imagem antiga e nenhuma nova é selecionada
        updatedImageUrl = ''; // Ou seja, permanece sem imagem
      }
      // Se imageFile existe, updatedImageUrl já foi atualizado

      const productDataToUpdate: Partial<Product> = {
        name: product.name,
        sku: product.sku,
        currentStock: product.currentStock,
        minStockLevel: product.minStockLevel,
        unitOfMeasure: product.unitOfMeasure,
        description: product.description,
        supplier: product.supplier,
        price: product.price,
        pricePerUnit: product.pricePerUnit, // Pode ser undefined
        location: product.location,
        imageUrl: updatedImageUrl, // Usa a URL atualizada (ou vazia)
        updatedAt: Timestamp.now(),
      };

      const productRef = doc(db, 'products', productId);
      await updateDoc(productRef, productDataToUpdate);
      setSuccess('Produto atualizado com sucesso!');
      router.push('/products'); // Redireciona para a lista de produtos após o sucesso
    } catch (err: unknown) {
      console.error("Erro ao atualizar produto:", err);
      const errorMessage = (err instanceof Error) ? err.message : 'Erro ao atualizar produto. Verifique sua conexão e os dados.';
      setError(errorMessage);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <ProtectedRoute allowedRoles={['admin', 'estoquista', 'granadmin']}>
        <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900">
                      <LoadingScreen type='data' message="Carregando" />
          
        </div>
      </ProtectedRoute>
    );
  }

  if (error && !product) { // Mostra erro se não conseguiu carregar o produto
    return (
      <ProtectedRoute allowedRoles={['admin', 'estoquista', 'granadmin']}>
        <div className="min-h-screen flex flex-col items-center justify-center bg-gray-100 dark:bg-gray-900 p-4">
          <div className="bg-red-100 border border-red-400 text-red-700 dark:bg-red-900 dark:text-red-300 px-4 py-3 rounded-lg relative mb-4 text-center">
            <p className="font-semibold text-lg mb-1">Erro ao carregar produto:</p>
            <p>{error}</p>
          </div>
          <Link href="/products" className="text-blue-600 hover:underline dark:text-blue-400">
            Voltar para a lista de produtos
          </Link>
        </div>
      </ProtectedRoute>
    );
  }

  // Se o produto for null (apesar do !product acima), ou se houver um erro grave sem produto carregado
  if (!product) {
    return (
      <ProtectedRoute allowedRoles={['admin', 'estoquista', 'granadmin']}>
        <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900 p-4 text-gray-700 dark:text-gray-300">
          Produto não encontrado ou um erro inesperado ocorreu.
        </div>
      </ProtectedRoute>
    );
  }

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
              Editar Produto: <span className="text-indigo-600 dark:text-indigo-400">{product.name}</span>
            </h1>
          </div>

          {/* Mensagens de Feedback */}
          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 dark:bg-red-900 dark:text-red-300 px-4 py-3 rounded-lg relative mb-4">
              {error}
            </div>
          )}
          {success && (
            <div className="bg-green-100 border border-green-400 text-green-700 dark:bg-green-900 dark:text-green-300 px-4 py-3 rounded-lg relative mb-4">
              {success}
            </div>
          )}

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
                             bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 dark:border-gray-600 appearance-none pr-8" // appearance-none para customizar seta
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
                <label htmlFor="supplier" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Fornecedor</label>
                <input
                  type="text"
                  id="supplier"
                  name="supplier"
                  value={product.supplier || ''}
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
                  value={product.pricePerUnit}
                  onChange={handleChange}
                  required
                  min="0"
                  step="0.01"
                  className="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm
                             bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 dark:border-gray-600"
                />
              </div>

              {/* Localização */}
              <div>
                <label htmlFor="location" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Localização</label>
                <input
                  type="text"
                  id="location"
                  name="location"
                  value={product.location || ''}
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
                  value={product.description || ''}
                  onChange={handleChange}
                  rows={3}
                  className="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm
                             bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 dark:border-gray-600 resize-y"
                ></textarea>
              </div>

              {/* Imagem do Produto */}
              <div className="md:col-span-2">
                <label htmlFor="image" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Imagem do Produto (Opcional)</label>
                
                {/* Preview da Imagem Atual */}
                {product.imageUrl && !imageFile ? (
                  <div className="mt-2 p-3 bg-gray-50 dark:bg-gray-700 rounded-md border border-gray-200 dark:border-gray-600 flex items-center space-x-4">
                    <p className="text-sm text-gray-600 dark:text-gray-400">Imagem atual:</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={product.imageUrl} alt="Produto Atual" className="w-24 h-24 object-cover rounded-md flex-shrink-0" />
                    <button
                      type="button"
                      onClick={handleRemoveCurrentImage}
                      className="inline-flex items-center text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200 text-sm font-medium transition-colors duration-150"
                      title="Remover imagem atual"
                    >
                      <MdDeleteForever className="mr-1" size={18} /> Remover
                    </button>
                  </div>
                ) : (
                  // Mensagem se não houver imagem atual e nenhuma nova selecionada
                  !imageFile && !product.imageUrl && (
                    <div className="mt-2 p-3 bg-gray-50 dark:bg-gray-700 rounded-md border border-gray-200 dark:border-gray-600 flex items-center text-sm text-gray-500 dark:text-gray-400">
                      <MdOutlineImageNotSupported className="mr-2" size={20} /> Nenhuma imagem definida para este produto.
                    </div>
                  )
                )}

                {/* Preview da Nova Imagem Selecionada */}
                {imageFile && (
                  <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900 rounded-md border border-blue-200 dark:border-blue-700 flex items-center space-x-4">
                    <p className="text-sm text-blue-800 dark:text-blue-200">Prévia da nova imagem:</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={URL.createObjectURL(imageFile)} alt="Nova Imagem Preview" className="w-24 h-24 object-cover rounded-md flex-shrink-0" />
                    <button
                      type="button"
                      onClick={() => {
                        setImageFile(null);
                        setError(null);
                        setSuccess("Prévia da nova imagem removida.");
                        // Restaura a URL da imagem original se houver uma, caso o usuário tenha desfeito a seleção
                        setProduct(prev => (prev && prev.imageUrl ? { ...prev, imageUrl: prev.imageUrl } : prev));
                      }}
                      className="inline-flex items-center text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200 text-sm font-medium transition-colors duration-150"
                      title="Remover nova imagem selecionada"
                    >
                      <MdDeleteForever className="mr-1" size={18} /> Remover Prévia
                    </button>
                  </div>
                )}

                {/* Input de Arquivo */}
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
                {!imageFile && product.imageUrl && ( // Mensagem para quando a imagem atual será mantida
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Nenhuma nova imagem selecionada. A imagem atual será mantida (ou removida se você clicou em "Remover").
                  </p>
                )}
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
                disabled={saving}
                className="py-2 px-6 border border-transparent rounded-md shadow-sm text-sm font-medium
                           text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500
                           disabled:opacity-50 disabled:cursor-not-allowed
                           dark:bg-indigo-700 dark:hover:bg-indigo-800 dark:focus:ring-indigo-600 dark:disabled:bg-indigo-900 transition-colors duration-200"
              >
                {saving ? (
                  <span className="flex items-center justify-center">
                                <LoadingScreen type='data' message="Carregando" />
                     Salvando...
                  </span>
                ) : (
                  <span className="flex items-center justify-center">
                    <MdSave className="mr-2" size={20} /> Salvar Alterações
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
