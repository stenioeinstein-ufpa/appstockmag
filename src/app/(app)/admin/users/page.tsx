// src/app/admin/users/page.tsx
'use client';

import { useState, useEffect, useCallback } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { useAuth } from '@/context/AuthContext';
import { db } from '@/lib/firebase';
import { collection, query, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { UserRole } from '@/types';
import { MdDelete, MdEdit, MdSave, MdCancel, MdPersonAdd, MdInfoOutline, MdArrowBack } from 'react-icons/md'; // Novos ícones
import { useNotification } from '@/components/Notification';
import Link from 'next/link';
import { LoadingScreen } from '@/components/loading/LoadingScreen';

// Atualização da interface AppUser para incluir jobTitle e matricula
interface AppUser {
  uid: string;
  email: string;
  displayName: string | null;
  matricula?: string;
  jobTitle?: string;
  role: UserRole;
  createdAt: number;
}

// --- Componente de Modal Customizado ---
interface CustomModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm?: () => void;
  title: string;
  message: string;
  type: 'confirm' | 'info' | 'success' | 'error';
}

const CustomModal: React.FC<CustomModalProps> = ({ isOpen, onClose, onConfirm, title, message, type }) => {
  if (!isOpen) return null;

  let bgColorClass = '';
  let textColorClass = '';
  let borderColorClass = '';
  let buttonColorClass = '';

  switch (type) {
    case 'confirm':
      bgColorClass = 'bg-blue-50 dark:bg-blue-900';
      textColorClass = 'text-blue-800 dark:text-blue-100';
      borderColorClass = 'border-blue-500';
      buttonColorClass = 'bg-blue-600 hover:bg-blue-700 focus:ring-blue-500';
      break;
    case 'success':
      bgColorClass = 'bg-green-50 dark:bg-green-900';
      textColorClass = 'text-green-800 dark:text-green-100';
      borderColorClass = 'border-green-500';
      buttonColorClass = 'bg-green-600 hover:bg-green-700 focus:ring-green-500';
      break;
    case 'error':
      bgColorClass = 'bg-red-50 dark:bg-red-900';
      textColorClass = 'text-red-800 dark:text-red-100';
      borderColorClass = 'border-red-500';
      buttonColorClass = 'bg-red-600 hover:bg-red-700 focus:ring-red-500';
      break;
    case 'info':
    default:
      bgColorClass = 'bg-gray-50 dark:bg-gray-700';
      textColorClass = 'text-gray-800 dark:text-gray-100';
      borderColorClass = 'border-gray-500';
      buttonColorClass = 'bg-gray-600 hover:bg-gray-700 focus:ring-gray-500';
      break;
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className={`relative ${bgColorClass} ${textColorClass} border-l-4 ${borderColorClass} rounded-lg shadow-xl p-6 w-full max-w-md mx-auto`}>
        <h3 className="text-xl font-bold mb-4">{title}</h3>
        <p className="mb-6">{message}</p>
        <div className="flex justify-end space-x-4">
          {type === 'confirm' && (
            <button
              onClick={onClose}
              className="px-4 py-2 bg-gray-300 text-gray-800 rounded-md hover:bg-gray-400 dark:bg-gray-600 dark:text-gray-200 dark:hover:bg-gray-500 transition-colors"
            >
              Cancelar
            </button>
          )}
          <button
            onClick={() => {
              if (onConfirm && type === 'confirm') {
                onConfirm();
              }
              onClose();
            }}
            className={`px-4 py-2 rounded-md text-white transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 ${buttonColorClass}`}
          >
            {type === 'confirm' ? 'Confirmar' : 'Ok'}
          </button>
        </div>
      </div>
    </div>
  );
};

// --- Componente de Modal de Registro de Usuário ---
interface RegisterUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRegister: (email: string, password: string, name: string, matricula: string, role: UserRole) => Promise<void>;
  loading: boolean;
}

const RegisterUserModal: React.FC<RegisterUserModalProps> = ({ isOpen, onClose, onRegister, loading }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [matricula, setMatricula] = useState('');
  const [role, setRole] = useState<UserRole>('pendente');
  const { addNotification } = useNotification();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password.trim()) {
      addNotification('Por favor, preencha todos os campos obrigatórios.', 'warning');
      return;
    }
    if (password.length < 6) {
      addNotification('A senha deve ter pelo menos 6 caracteres.', 'warning');
      return;
    }

    try {
      await onRegister(email, password, name, matricula, role);
      // Limpa o formulário após o sucesso
      setName('');
      setEmail('');
      setPassword('');
      setMatricula('');
      setRole('pendente');
      onClose(); // Fecha o modal
    } catch (err) {
      // O erro já é tratado pelo AuthContext e useNotification
      // console.error("Erro no registro via modal:", err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 rounded-lg shadow-xl p-6 w-full max-w-md mx-auto relative">
        <h3 className="text-2xl font-bold mb-6 text-center">Registrar Novo Usuário</h3>
        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label htmlFor="registerName" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Nome Completo <span className="text-red-500">*</span></label>
            <input
              type="text"
              id="registerName"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              required
              disabled={loading}
            />
          </div>
          <div className="mb-4">
            <label htmlFor="registerEmail" className="block text-sm font-medium text-gray-700 dark:text-gray-300">E-mail <span className="text-red-500">*</span></label>
            <input
              type="email"
              id="registerEmail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              required
              disabled={loading}
            />
          </div>
          <div className="mb-4">
            <label htmlFor="registerPassword" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Senha <span className="text-red-500">*</span></label>
            <input
              type="password"
              id="registerPassword"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              required
              disabled={loading}
            />
          </div>
          <div className="mb-4">
            <label htmlFor="registerMatricula" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Matrícula (Opcional)</label>
            <input
              type="text"
              id="registerMatricula"
              value={matricula}
              onChange={(e) => setMatricula(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              disabled={loading}
            />
          </div>
          <div className="mb-6">
            <label htmlFor="registerRole" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Nível de Permissão <span className="text-red-500">*</span></label>
            <select
              id="registerRole"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              required
              disabled={loading}
            >
              <option value="pendente">Pendente</option>
              <option value="visualizador">Visualizador</option>
              <option value="estoquista">Estoquista</option>
              <option value="tecnico">Técnico</option>
              <option value="admin">Administrador</option>
              <option value="granadmin">Gran Admin</option>
            </select>
          </div>
          <div className="flex justify-end space-x-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-300 text-gray-800 rounded-md hover:bg-gray-400 dark:bg-gray-600 dark:text-gray-200 dark:hover:bg-gray-500 transition-colors"
              disabled={loading}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              disabled={loading}
            >
              {loading ? 'Registrando...' : 'Registrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default function UserManagementPage() {
  const { user, role, loading: authLoading, register } = useAuth();
  const router = useRouter();
  const { addNotification } = useNotification();

  const [users, setUsers] = useState<AppUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingRole, setEditingRole] = useState<UserRole>('pendente');
  const [editingJobTitle, setEditingJobTitle] = useState<string>('');

  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [isRegisteringUser, setIsRegisteringUser] = useState(false);

  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [confirmModalTitle, setConfirmModalTitle] = useState('');
  const [confirmModalMessage, setConfirmModalMessage] = useState('');
  const [confirmModalType, setConfirmModalType] = useState<'confirm' | 'info' | 'success' | 'error'>('info');
  const [userToDelete, setUserToDelete] = useState<{ uid: string; displayName: string | null } | null>(null);

  useEffect(() => {
    // Redireciona se não for admin ou granadmin após a autenticação carregar
    if (!authLoading && !['admin', 'granadmin'].includes(role || '')) {
      router.push('/dashboard');
      return;
    }

    if (['admin', 'granadmin'].includes(role || '')) {
      const q = query(collection(db, 'users'));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const usersList: AppUser[] = snapshot.docs.map(d => ({
          uid: d.id,
          email: d.data().email,
          displayName: d.data().displayName || d.data().email,
          matricula: d.data().matricula || '',
          jobTitle: d.data().jobTitle || 'Não Atribuído',
          role: d.data().role as UserRole,
          createdAt: d.data().createdAt,
        })) as AppUser[];
        setUsers(usersList);
        setLoadingUsers(false);
      }, (err) => {
        console.error("Erro ao buscar usuários:", err);
        setError("Erro ao carregar lista de usuários. Tente novamente.");
        setLoadingUsers(false);
        addNotification("Erro ao carregar lista de usuários.", "error");
      });
      return () => unsubscribe();
    }
  }, [role, authLoading, router, addNotification]);

  const handleEditClick = useCallback((appUser: AppUser) => {
    setEditingUserId(appUser.uid);
    setEditingRole(appUser.role);
    setEditingJobTitle(appUser.jobTitle || 'Não Atribuído');
  }, []);

  const handleCancelEdit = useCallback(() => {
    setEditingUserId(null);
    setError(null); // Limpa erros ao cancelar
  }, []);

  const handleSaveEdit = useCallback(async (userId: string) => {
    if (!user || user.uid === userId) {
      addNotification('Você não pode alterar suas próprias permissões ou cargo aqui. Use a tela de perfil se necessário.', 'warning');
      return;
    }

    // Exemplo de UID de super administrador que não pode ser editado
    // Se você tiver um UID fixo para um super admin que nunca deve ser alterado:
    // if (userId === 'SEU_UID_DE_SUPER_ADMIN_AQUI') {
    //   addNotification('Não é possível alterar o nível de permissão ou cargo do super administrador principal.', 'error');
    //   return;
    // }

    try {
      const userRef = doc(db, 'users', userId);
      await updateDoc(userRef, {
        role: editingRole,
        jobTitle: editingJobTitle,
      });
      setEditingUserId(null);
      addNotification('Usuário atualizado com sucesso!', 'success');
    } catch (err: any) {
      console.error("Erro ao atualizar usuário:", err);
      addNotification(err.message || 'Erro ao atualizar usuário.', 'error');
    }
  }, [user, editingRole, editingJobTitle, addNotification]);

  // --- Funções para o Modal de Confirmação de Exclusão ---
  const confirmDeleteUser = useCallback((uid: string, displayName: string | null) => {
    if (!user || user.uid === uid) {
      addNotification('Você não pode excluir sua própria conta.', 'warning');
      return;
    }

    // Exemplo de UID de super administrador que não pode ser excluído
    // if (uid === 'SEU_UID_DE_SUPER_ADMIN_AQUI') {
    //   addNotification('Não é possível excluir a conta do super administrador principal.', 'error');
    //   return;
    // }

    setUserToDelete({ uid, displayName });
    setConfirmModalTitle('Confirmar Exclusão');
    setConfirmModalMessage(`Tem certeza que deseja excluir o usuário "${displayName || uid}"? Esta ação é irreversível.`);
    setConfirmModalType('confirm');
    setIsConfirmModalOpen(true);
  }, [user, addNotification]);

  const handleConfirmDelete = useCallback(async () => {
    if (!userToDelete) return;

    const { uid, displayName } = userToDelete;
    setIsConfirmModalOpen(false); // Fecha o modal de confirmação

    try {
      // NOTE: Isso APENAS deleta o documento do usuário no Firestore.
      // Para deletar o usuário do Firebase Authentication, você DEVE usar
      // uma Cloud Function ou o Admin SDK de um servidor backend por segurança.
      await deleteDoc(doc(db, 'users', uid));
      addNotification(`Usuário "${displayName || uid}" excluído com sucesso.`, 'success');
    } catch (err: any) {
      console.error("Erro ao excluir usuário:", err);
      addNotification(err.message || 'Erro ao excluir usuário. Verifique se você tem permissão ou se o usuário não é um super admin.', 'error');
    } finally {
      setUserToDelete(null);
    }
  }, [userToDelete, addNotification]);

  const closeConfirmModal = useCallback(() => {
    setIsConfirmModalOpen(false);
    setUserToDelete(null);
  }, []);

  // --- Funções para o Modal de Registro de Usuário ---
  const openRegisterModal = useCallback(() => {
    setIsRegisterModalOpen(true);
  }, []);

  const closeRegisterModal = useCallback(() => {
    setIsRegisterModalOpen(false);
    setIsRegisteringUser(false); // Garante que o loading do registro seja resetado
  }, []);

  const handleRegisterUser = useCallback(async (email: string, password: string, name: string, matricula: string, userRole: UserRole) => {
    setIsRegisteringUser(true);
    try {
      await register(email, password, name, matricula, userRole);
      // addNotification já é chamada dentro do AuthContext.register
      closeRegisterModal(); // Fecha o modal após o registro bem-sucedido
    } catch (err) {
      // Erro já é tratado pelo AuthContext e useNotification
      // console.error("Erro no registro via modal:", err);
    } finally {
      setIsRegisteringUser(false);
    }
  }, [register, closeRegisterModal]);

  if (authLoading || (role && !['admin', 'granadmin'].includes(role))) {
    return (
      <ProtectedRoute allowedRoles={['admin', 'granadmin']}>
        <LoadingScreen type='data' message="Carregando" />
      </ProtectedRoute>
    );
  }

  if (error) {
    return (
      <ProtectedRoute allowedRoles={['admin', 'granadmin']}>
        <div className="bg-red-100 border border-red-400 text-red-700 dark:bg-red-900 dark:text-red-300 px-4 py-3 rounded relative m-8">
          <strong className="font-bold">Erro:</strong>
          <span className="block sm:inline ml-2">{error}</span>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute allowedRoles={['admin', 'granadmin']}>
      <div className="min-h-screen bg-gray-100 dark:bg-gray-950 p-4 md:p-8">
        <div className="max-w-7xl mx-auto">
          {/* Page Header */}
          <div className="flex items-center justify-between mb-6 flex-col sm:flex-row text-center sm:text-left">
            <h1 className="text-2xl md:text-3xl text-gray-800 dark:text-white font-bold mb-4 sm:mb-0">
              <Link href="/dashboard" className="text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 mr-3 transition-colors duration-150" title="Voltar ao Dashboard">
                <MdArrowBack size={28} />
              </Link>
              Gerenciamento de Usuários
            </h1>
            <button
              onClick={openRegisterModal}
              className="py-2 px-4 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200 flex items-center space-x-2"
              disabled={isRegisteringUser} // Desabilita enquanto um registro está em andamento
            >
              <MdPersonAdd size={20} />
              <span>Adicionar Novo Usuário</span>
            </button>
          </div>

          {/* Informative message about backend operations */}
          <div className="bg-blue-100 border border-blue-400 text-blue-700 dark:bg-blue-900 dark:text-blue-300 px-4 py-3 rounded relative mb-8 max-w-4xl mx-auto flex items-center space-x-3">
            <MdInfoOutline size={24} className="flex-shrink-0" />
            <span>
              <strong className="font-bold">Atenção:</strong> A **exclusão completa** de usuários (incluindo a conta de autenticação) e a **alteração de permissões críticas** devem ser realizadas por meio de <strong className="text-red-500">Cloud Functions</strong> ou um <strong className="text-red-500">backend seguro</strong> para garantir a integridade e segurança do sistema Firebase. Esta interface permite a edição do documento do usuário no Firestore, mas não afeta a autenticação diretamente para exclusão.
            </span>
          </div>

          {loadingUsers ? (
            <LoadingScreen type='data' message="Carregando" />
          ) : users.length === 0 ? (
            <p className="text-gray-600 dark:text-gray-400 text-center py-8">Nenhum usuário cadastrado além de você.</p>
          ) : (
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md max-w-full mx-auto border border-gray-200 dark:border-gray-700 overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Nome (Matrícula)</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">E-mail</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Nível de Permissão</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Cargo</th>
                    <th scope="col" className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Ações</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {users.map((appUser) => (
                    <tr key={appUser.uid} className="hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors duration-150">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-100">
                        {appUser.displayName || 'N/A'} {appUser.matricula ? `(${appUser.matricula})` : ''}
                        {appUser.uid === user?.uid && <span className="ml-2 text-blue-500 text-xs font-normal">(Você)</span>}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">{appUser.email}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300 capitalize">
                        {editingUserId === appUser.uid ? (
                          <select
                            value={editingRole}
                            onChange={(e) => setEditingRole(e.target.value as UserRole)}
                            className="mt-1 block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                            disabled={appUser.uid === user?.uid /* || appUser.uid === 'SEU_SUPER_ADMIN_UID_AQUI' */}
                          >
                            <option value="pendente">Pendente</option>
                            <option value="visualizador">Visualizador</option>
                            <option value="estoquista">Estoquista</option>
                            <option value="tecnico">Técnico</option>
                            <option value="admin">Administrador</option>
                            <option value="granadmin">Gran Admin</option>
                          </select>
                        ) : (
                          appUser.role
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">
                        {editingUserId === appUser.uid ? (
                          <input
                            type="text"
                            value={editingJobTitle}
                            onChange={(e) => setEditingJobTitle(e.target.value)}
                            className="mt-1 block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                          />
                        ) : (
                          appUser.jobTitle || 'Não Atribuído'
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-center text-sm font-medium">
                        {editingUserId === appUser.uid ? (
                          <div className="flex items-center justify-center space-x-2">
                            <button
                              onClick={() => handleSaveEdit(appUser.uid)}
                              className="text-green-600 hover:text-green-900 dark:text-green-400 dark:hover:text-green-200 inline-flex items-center disabled:opacity-50"
                              disabled={appUser.uid === user?.uid /* || appUser.uid === 'SEU_SUPER_ADMIN_UID_AQUI' */}
                              title="Salvar alterações"
                            >
                              <MdSave className="mr-1" size={20} /> Salvar
                            </button>
                            <button
                              onClick={handleCancelEdit}
                              className="text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200 inline-flex items-center"
                              title="Cancelar edição"
                            >
                              <MdCancel className="mr-1" size={20} /> Cancelar
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center space-x-2">
                            <button
                              onClick={() => handleEditClick(appUser)}
                              className="text-indigo-600 hover:text-indigo-900 dark:text-indigo-400 dark:hover:text-indigo-200 inline-flex items-center disabled:opacity-50"
                              disabled={appUser.uid === user?.uid /* || appUser.uid === 'SEU_SUPER_ADMIN_UID_AQUI' */}
                              title="Editar usuário"
                            >
                              <MdEdit className="mr-1" size={20} /> Editar
                            </button>
                            <button
                              onClick={() => confirmDeleteUser(appUser.uid, appUser.displayName)}
                              className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-200 inline-flex items-center disabled:opacity-50"
                              disabled={appUser.uid === user?.uid /* || appUser.uid === 'SEU_SUPER_ADMIN_UID_AQUI' */}
                              title="Excluir usuário"
                            >
                              <MdDelete className="mr-1" size={20} /> Excluir
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Renderiza o Modal de Confirmação/Feedback */}
      <CustomModal
        isOpen={isConfirmModalOpen}
        onClose={closeConfirmModal}
        onConfirm={handleConfirmDelete}
        title={confirmModalTitle}
        message={confirmModalMessage}
        type={confirmModalType}
      />

      {/* Renderiza o Modal de Registro de Usuário */}
      <RegisterUserModal
        isOpen={isRegisterModalOpen}
        onClose={closeRegisterModal}
        onRegister={handleRegisterUser}
        loading={isRegisteringUser}
      />
    </ProtectedRoute>
  );
}
