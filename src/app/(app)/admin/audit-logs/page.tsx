// src/app/admin/audit-logs/page.tsx
'use client';

import { useEffect, useState, useCallback } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, limit, startAfter, getDocs, Timestamp } from 'firebase/firestore';
import { AuditLog } from '@/types';
import { useNotification } from '@/components/Notification';
import Link from 'next/link';
import { MdArrowBack, MdInfoOutline } from 'react-icons/md'; // Importa o ícone de seta para trás
import { LoadingScreen } from '@/components/loading/LoadingScreen';

const PAGE_SIZE = 20; // Define o número de logs por página

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true); // Indica carregamento inicial (tela toda)
  const [error, setError] = useState<string | null>(null);
  const [lastDoc, setLastDoc] = useState<any>(null); // Último documento do snapshot para paginação
  const [hasMore, setHasMore] = useState(true); // Indica se há mais logs para carregar
  const [loadingMore, setLoadingMore] = useState(false); // Indica carregamento de mais logs (para o botão)
  const { addNotification } = useNotification(); // Hook para exibir notificações

  // Função para buscar os logs INICIAIS
  const fetchInitialLogs = useCallback(async () => {
    setLoading(true);
    setLogs([]); // Limpa logs anteriores em um novo carregamento
    setLastDoc(null);
    setHasMore(true);
    setError(null);

    try {
      const q = query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(PAGE_SIZE));
      const querySnapshot = await getDocs(q);
      const logsList: AuditLog[] = querySnapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          action: data.action || 'UNKNOWN_ACTION',
          timestamp: data.timestamp instanceof Timestamp ? data.timestamp : Timestamp.now(),
          userId: data.userId || 'N/A',
          userName: data.userName || 'Usuário Desconhecido',
          userEmail: data.userEmail || 'N/A',
          targetId: data.targetId || 'N/A',
          details: data.details || {},
        } as AuditLog;
      });

      setLogs(logsList);
      setLastDoc(querySnapshot.docs[querySnapshot.docs.length - 1] || null);
      setHasMore(logsList.length === PAGE_SIZE);

    } catch (err: any) {
      console.error("Erro ao buscar logs de auditoria (inicial):", err);
      addNotification("Erro ao carregar logs de auditoria. Por favor, tente novamente.", 'error');
      setError('Não foi possível carregar os logs. Verifique sua conexão ou tente novamente.');
    } finally {
      setLoading(false); // Define como false após o carregamento inicial
    }
  }, [addNotification]);

  // Função para buscar MAIS logs (para paginação)
  const fetchMoreLogs = useCallback(async () => {
    if (!lastDoc) { // Se não há lastDoc, não há mais dados
      setHasMore(false);
      setLoadingMore(false);
      return;
    }
    setLoadingMore(true); // Ativa o spinner do botão
    setError(null);

    try {
      const q = query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), startAfter(lastDoc), limit(PAGE_SIZE));
      const querySnapshot = await getDocs(q);
      const logsList: AuditLog[] = querySnapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          action: data.action || 'UNKNOWN_ACTION',
          timestamp: data.timestamp instanceof Timestamp ? data.timestamp : Timestamp.now(),
          userId: data.userId || 'N/A',
          userName: data.userName || 'Usuário Desconhecido',
          userEmail: data.userEmail || 'N/A',
          targetId: data.targetId || 'N/A',
          details: data.details || {},
        } as AuditLog;
      });

      setLogs(prevLogs => [...prevLogs, ...logsList]); // Anexa os novos logs aos existentes
      setLastDoc(querySnapshot.docs[querySnapshot.docs.length - 1] || null);
      setHasMore(logsList.length === PAGE_SIZE);

    } catch (err: any) {
      console.error("Erro ao buscar mais logs de auditoria:", err);
      addNotification("Erro ao carregar mais logs de auditoria. Por favor, tente novamente.", 'error');
      setError('Não foi possível carregar mais logs. Verifique sua conexão ou tente novamente.');
    } finally {
      setLoadingMore(false); // Desativa o spinner do botão
    }
  }, [lastDoc, addNotification]);

  // Efeito para carregar os logs na montagem do componente (APENAS UMA VEZ)
  useEffect(() => {
    fetchInitialLogs();
  }, [fetchInitialLogs]);

  // Função para formatar o objeto de detalhes para exibição
  const formatDetails = (details: Record<string, any> | undefined) => {
    if (!details || Object.keys(details).length === 0) {
      return '{}'; // Retorna um objeto JSON vazio formatado
    }
    // Usa JSON.stringify com 2 espaços para indentação para melhor legibilidade
    return JSON.stringify(details, null, 2);
  };

  const handleLoadMore = useCallback(() => {
    if (hasMore && !loadingMore) {
      fetchMoreLogs(); // Chama a função para buscar mais logs
    }
  }, [hasMore, loadingMore, fetchMoreLogs]);

  return (
    // Protege a rota para garantir que apenas administradores possam acessá-la
    <ProtectedRoute allowedRoles={['admin', 'granadmin']}>
      <div className="min-h-screen bg-gray-100 dark:bg-gray-950 p-4 sm:p-6 md:p-8">
        <div className="max-w-7xl mx-auto">
          {/* Cabeçalho da Página */}
          <div className="flex items-center justify-between mb-6 flex-col sm:flex-row text-center sm:text-left">
            <h1 className="text-2xl md:text-3xl text-gray-800 dark:text-white font-bold mb-4 sm:mb-0">
              <Link href="/dashboard" className="text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 mr-3 transition-colors duration-150" title="Voltar ao Dashboard">
                <MdArrowBack size={28} />
              </Link>
              Logs de Auditoria
            </h1>
          </div>

          {/* Condicional para exibir estados de carregamento, erro ou a tabela */}
          {loading && !loadingMore ? (
            <LoadingScreen type='data' message='Carregando dados...' />

          ) : error ? (
            <div className="bg-red-100 border border-red-400 text-red-700 dark:bg-red-900 dark:text-red-300 px-4 py-3 rounded-lg relative mb-4 text-center">
              <p className="font-semibold text-lg mb-1">Ocorreu um erro:</p>
              <p>{error}</p>
            </div>
          ) : logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-4 bg-white dark:bg-gray-800 rounded-lg shadow-md border border-gray-200 dark:border-gray-700">
              <MdInfoOutline size={48} className="text-gray-400 dark:text-gray-500 mb-4" />
              <p className="text-xl font-medium text-gray-600 dark:text-gray-400 text-center">
                Nenhum log de auditoria encontrado.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg max-w-full mx-auto border border-gray-200 dark:border-gray-700 overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-100 dark:bg-gray-700">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-600 dark:text-gray-300 uppercase tracking-wider">Data/Hora</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-600 dark:text-gray-300 uppercase tracking-wider">Ação</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-600 dark:text-gray-300 uppercase tracking-wider">Usuário</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-600 dark:text-gray-300 uppercase tracking-wider">Alvo (ID)</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-600 dark:text-gray-300 uppercase tracking-wider">Detalhes</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors duration-150">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700 dark:text-gray-300"> {/* Cor de texto padrão */}
                        {log.timestamp.toDate().toLocaleString('pt-BR')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-100">
                        {log.action.replace(/_/g, ' ')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700 dark:text-gray-300">
                        {log.userName} ({log.userEmail})
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700 dark:text-gray-300">
                        {log.targetId || 'N/A'}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-700 dark:text-gray-300">
                        <pre className="whitespace-pre-wrap text-xs bg-gray-100 dark:bg-gray-700 p-3 rounded-md max-h-32 overflow-y-auto border border-gray-300 dark:border-gray-600 font-mono text-gray-800 dark:text-gray-200">
                          {formatDetails(log.details)}
                        </pre>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {/* Botão "Carregar Mais Logs" */}
              {hasMore && (
                <div className="p-4 text-center border-t border-gray-200 dark:border-gray-700">
                  <button
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="py-2 px-6 border border-transparent rounded-md shadow-sm text-sm font-medium text-white
                               bg-indigo-700 hover:bg-indigo-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-600
                               disabled:opacity-50 disabled:bg-indigo-400 dark:bg-indigo-600 dark:hover:bg-indigo-700 dark:focus:ring-indigo-500 dark:disabled:bg-indigo-800
                               transition-colors duration-200"
                  >
                    {loadingMore ? (
                      <span className="flex items-center justify-center">
                        <LoadingScreen type="data" 
        message="Carregando..." /> Carregando...
                      </span>
                    ) : (
                      'Carregar Mais Logs'
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </ProtectedRoute>
  );
}
