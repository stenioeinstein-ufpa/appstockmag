// src/context/AuthContext.tsx
'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  sendPasswordResetEmail,
  User as FirebaseUser,
  getIdToken, // Importado para obter o token do admin
  signInWithCustomToken, // Importado para reautenticar o admin
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, Timestamp, collection, addDoc, serverTimestamp } from 'firebase/firestore'; // Re-adicionado imports para audit logs
import { auth, db } from '@/lib/firebase';
import { User, UserRole } from '@/types';
import { useNotification } from '@/components/Notification';
import { useRouter } from 'next/navigation';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  role: UserRole | null;
  register: (email: string, password: string, name: string, matricula: string, role: UserRole) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updateUserRole: (uid: string, newRole: UserRole) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<UserRole | null>(null);
  const { addNotification } = useNotification();
  const router = useRouter();

  // Helper function to get error message safely
  const getErrorMessage = (err: unknown): string => {
    if (err instanceof Error) {
      return err.message;
    }
    if (typeof err === 'object' && err !== null && 'code' in err && typeof (err as any).code === 'string') {
      const firebaseError = err as any;
      switch (firebaseError.code) {
        case 'auth/weak-password':
          return 'A senha deve ter pelo menos 6 caracteres.';
        case 'auth/invalid-email':
          return 'Formato de e-mail inválido.';
        case 'auth/user-not-found':
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
        case 'auth/email-already-in-use': // Consolidado para retornar a mesma mensagem de credenciais inválidas
          return 'E-mail ou senha inválidos.';
        default:
          return firebaseError.message || 'Ocorreu um erro desconhecido.'; // Removido "do Firebase"
      }
    }
    return 'Ocorreu um erro desconhecido.';
  };

  // Função para Registrar Logs de Auditoria
  const createAuditLog = useCallback(async (
    action: string,
    userEmail: string | null | undefined,
    userId: string | null | undefined,
    details?: Record<string, any>
  ) => {
    try {
      await addDoc(collection(db, 'auditLogs'), {
        timestamp: serverTimestamp(),
        action,
        userEmail: userEmail || 'Sistema/Desconhecido',
        userId: userId || 'N/A',
        details: details || {},
      });
    } catch (error) {
      console.error('Erro ao registrar log de auditoria:', error);
    }
  }, []);

  // Função para buscar os dados do usuário no Firestore
  const fetchUserData = useCallback(async (firebaseUser: FirebaseUser) => {
    const userDocRef = doc(db, 'users', firebaseUser.uid);
    try {
      const userDocSnap = await getDoc(userDocRef);
      if (userDocSnap.exists()) {
        const userData = userDocSnap.data() as Omit<User, 'uid'>;
        setUser({ uid: firebaseUser.uid, ...userData });
        setRole(userData.role);
      } else {
        // Se o documento do usuário não existe no Firestore, cria um com papel 'pendente'
        const newUser: User = {
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Usuário Novo',
          role: 'pendente',
          matricula: '',
          createdAt: Timestamp.now().toMillis(),
          lastLoginAt: Timestamp.now().toMillis(),
        };
        await setDoc(userDocRef, newUser);
        setUser(newUser);
        setRole('pendente');
        addNotification('Sua conta foi criada. Aguarde a aprovação de um administrador.', 'info', 8000);
        createAuditLog(
          'user_registered_auth', // Log para auto-registro
          newUser.email,
          newUser.uid,
          { displayName: newUser.displayName, role: newUser.role, matricula: newUser.matricula }
        );
      }
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err);
      addNotification(`Erro ao carregar perfil: ${errorMessage}`, 'error');
      setUser(null);
      setRole(null);
    }
  }, [addNotification, createAuditLog]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const userDocRef = doc(db, 'users', firebaseUser.uid);
        // Atualiza o lastLoginAt no documento do usuário
        await updateDoc(userDocRef, {
          lastLoginAt: Timestamp.now().toMillis(),
        }).catch(updateError => {
          console.error("Erro ao atualizar lastLoginAt:", updateError);
        });
        await fetchUserData(firebaseUser);
      } else {
        setUser(null);
        setRole(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [fetchUserData]);

  const register = useCallback(async (email: string, password: string, name: string, matricula: string, newRole: UserRole) => {
    setLoading(true);
    let originalAdminUser: FirebaseUser | null = null;
    let adminToken: string | null = null;

    // Captura o usuário administrador atual e seu token ANTES de criar o novo usuário
    if (auth.currentUser) {
      originalAdminUser = auth.currentUser;
      try {
        adminToken = await originalAdminUser.getIdToken();
        console.log("Admin token captured:", adminToken); // Para depuração
      } catch (tokenError) {
        console.error("Erro ao capturar token do administrador:", tokenError);
        addNotification("Erro ao capturar sessão do administrador. Tente novamente.", 'error');
        setLoading(false);
        throw tokenError;
      }
    } else {
      // Este cenário pode ocorrer se o registro for de um usuário se auto-registrando
      // e não de um admin criando outro usuário.
      console.warn("Nenhum usuário logado. Prosseguindo com o registro sem reautenticação do admin.");
    }

    try {
      // Cria o novo usuário no Firebase Authentication.
      // ATENÇÃO: Esta função automaticamente loga o usuário recém-criado.
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const firebaseUser = userCredential.user;

      await updateProfile(firebaseUser, {
        displayName: name,
      });

      const userDocRef = doc(db, 'users', firebaseUser.uid);
      const userData: User = {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        displayName: name,
        role: newRole,
        matricula: matricula,
        createdAt: Timestamp.now().toMillis(),
        lastLoginAt: Timestamp.now().toMillis(),
      };
      await setDoc(userDocRef, userData);

      // --- PARTE CRÍTICA: Reverter a sessão para o administrador original ---
      // Isso é necessário porque createUserWithEmailAndPassword loga o novo usuário.
      if (originalAdminUser && adminToken) {
        console.log("Deslogando novo usuário e reautenticando administrador..."); // Para depuração
        await signOut(auth); // Desloga o usuário recém-criado
        await signInWithCustomToken(auth, adminToken); // Reloga o administrador original
        console.log("Administrador reautenticado com sucesso."); // Para depuração
      }

      // Adiciona notificação de sucesso.
      //setUser e setRole não são atualizados aqui porque o onAuthStateChanged
      //será acionado após a reautenticação do admin e atualizará o estado corretamente.
      addNotification('Usuário registrado com sucesso!', 'success');
      createAuditLog(
        'user_registered_manual', // Log para registro manual por admin
        email,
        firebaseUser.uid,
        { displayName: name, role: newRole, matricula: matricula, registeredBy: originalAdminUser?.uid }
      );

    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err);
      addNotification(errorMessage, 'error');
      createAuditLog(
        'user_registration_failed',
        email,
        null,
        { error: errorMessage }
      );
      throw err;
    } finally {
      setLoading(false);
    }
  }, [addNotification, getErrorMessage, createAuditLog]); // Removido 'router' das dependências, pois o redirecionamento é externo

  const login = useCallback(async (email: string, password: string) => {
    setLoading(true);
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const firebaseUser = userCredential.user;

      const userDocRef = doc(db, 'users', firebaseUser.uid);
      // Atualiza o lastLoginAt no documento do usuário
      await updateDoc(userDocRef, {
        lastLoginAt: Timestamp.now().toMillis(),
      });

      await fetchUserData(firebaseUser); // Busca os dados completos do usuário e atualiza o contexto
      addNotification('Login realizado com sucesso!', 'success');
      router.push('/dashboard'); // Redireciona para o dashboard
      createAuditLog(
        'user_login',
        firebaseUser.email,
        firebaseUser.uid,
        { status: 'success' }
      );

    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err);
      addNotification(errorMessage, 'error');
      createAuditLog(
        'user_login_failed',
        email,
        null,
        { error: errorMessage }
      );
      throw err;
    } finally {
      setLoading(false);
    }
  }, [addNotification, fetchUserData, router, getErrorMessage, createAuditLog]);

  const logout = useCallback(async () => {
    setLoading(true);
    // Captura o email e UID do usuário ANTES de deslogar
    const currentUserEmail = user?.email || auth.currentUser?.email;
    const currentUserId = user?.uid || auth.currentUser?.uid;

    try {
      // --- LOG DE AUDITORIA: Logout de Usuário (MOVIDO PARA ANTES DO SIGNOUT) ---
      await createAuditLog(
        'user_logout',
        currentUserEmail,
        currentUserId,
        { status: 'success' }
      );

      await signOut(auth); // Desloga o usuário
      router.push('/'); // Redireciona para a página inicial
      setUser(null); // Limpa o estado do usuário
      setRole(null); // Limpa o papel
      addNotification('Logout realizado com sucesso!', 'info');

    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err);
      addNotification(`Erro ao fazer logout: ${errorMessage}`, 'error');
      // O log de falha de logout tenta usar as credenciais capturadas,
      // mas se o signOut falhou, auth.currentUser pode ainda estar válido.
      createAuditLog(
        'user_logout_failed',
        currentUserEmail, // Tenta usar o email que tentou deslogar
        currentUserId,    // Tenta usar o ID que tentou deslogar
        { error: errorMessage }
      );
      throw err;
    } finally {
      setLoading(false);
    }
  }, [addNotification, router, user, getErrorMessage, createAuditLog]);

  const resetPassword = useCallback(async (email: string) => {
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email);
      addNotification('E-mail de redefinição de senha enviado!', 'success');
      createAuditLog(
        'password_reset_requested',
        email,
        null,
        { status: 'success' }
      );
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err);
      addNotification(errorMessage, 'error');
      createAuditLog(
        'password_reset_failed',
        email,
        null,
        { error: errorMessage }
      );
      throw err;
    } finally {
      setLoading(false);
    }
  }, [addNotification, getErrorMessage, createAuditLog]);

  const updateUserRole = useCallback(async (uid: string, newRole: UserRole) => {
    setLoading(true);
    const actingUserEmail = user?.email; // Quem está realizando a ação (admin)
    const actingUserId = user?.uid;

    try {
      const userDocRef = doc(db, 'users', uid);
      const oldRole = (await getDoc(userDocRef)).data()?.role; // Busca o papel antigo

      await updateDoc(userDocRef, { role: newRole });
      // Se o usuário atualizou o próprio papel, atualiza o estado local
      if (user && user.uid === uid) {
        setUser(prev => prev ? { ...prev, role: newRole } : null);
        setRole(newRole);
      }
      addNotification(`Cargo do usuário ${uid} atualizado para ${newRole}.`, 'success');
      createAuditLog(
        'user_role_updated',
        actingUserEmail,
        actingUserId,
        { targetUserId: uid, oldRole: oldRole, newRole: newRole }
      );
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err);
      addNotification(`Erro ao atualizar cargo: ${errorMessage}`, 'error');
      createAuditLog(
        'user_role_update_failed',
        actingUserEmail,
        actingUserId,
        { targetUserId: uid, error: errorMessage }
      );
      throw err;
    } finally {
      setLoading(false);
    }
  }, [addNotification, user, getErrorMessage, createAuditLog]);

  const memoizedValue = React.useMemo(() => ({
    user,
    loading,
    role,
    register,
    login,
    logout,
    resetPassword,
    updateUserRole,
  }), [user, loading, role, register, login, logout, resetPassword, updateUserRole]);

  return (
    <AuthContext.Provider value={memoizedValue}>
      {children}
    </AuthContext.Provider>
  );
};
