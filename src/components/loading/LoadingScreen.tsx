import { motion } from 'framer-motion';
import { Package, Loader2, Database, Zap, Shield, Activity } from 'lucide-react';
import { Progress } from '../ui/progress';
import { NameApp } from '../ui/nameapp';

interface LoadingScreenProps {
  type?: 'initial' | 'operation' | 'auth' | 'data';
  message?: string;
  progress?: number;
  showProgress?: boolean;
}

const loadingMessages = {
  initial: [
    'Inicializando sistema...',
    'Carregando componentes...',
    'Configurando ambiente...',
    'Quase pronto!'
  ],
  operation: [
    'Processando operação...',
    'Atualizando dados...',
    'Sincronizando...',
    'Finalizando...'
  ],
  auth: [
    'Verificando credenciais...',
    'Autenticando usuário...',
    'Carregando perfil...',
    'Configurando sessão...'
  ],
  data: [
    'Carregando dados...',
    'Sincronizando estoque...',
    'Atualizando relatórios...',
    'Processando informações...'
  ]
};

const loadingIcons = {
  initial: Package,
  operation: Zap,
  auth: Shield,
  data: Database
};

export function LoadingScreen({ 
  type = 'initial', 
  message, 
  progress, 
  showProgress = false 
}: LoadingScreenProps) {
  const Icon = loadingIcons[type];
  const messages = loadingMessages[type];
  
  // Animação do logo principal
  const logoVariants = {
    initial: { scale: 0.8, opacity: 0 },
    animate: { 
      scale: 1, 
      opacity: 1,
      transition: {
        duration: 0.6,
      }
    }
  };

  // Animação de rotação contínua
  // const spinVariants = {
  //   animate: {
  //     rotate: 360,
  //     transition: {
  //       duration: 2,
  //       repeat: Infinity,
  //     }
  //   }
  // };

  // Animação de pulso
  const pulseVariants = {
    animate: {
      scale: [1, 1.05, 1],
      opacity: [0.7, 1, 0.7],
      transition: {
        duration: 2,
        repeat: Infinity,
      }
    }
  };

  // Animação dos elementos flutuantes
  const floatingVariants = {
    animate: {
      y: [0, -15, 0],
      rotate: [0, 5, -5, 0],
      transition: {
        duration: 4,
        repeat: Infinity,
      }
    }
  };

  // Animação de texto
  const textVariants = {
    initial: { opacity: 0, y: 10 },
    animate: { 
      opacity: 1, 
      y: 0,
      transition: {
        duration: 0.4,
        delay: 0.3
      }
    }
  };

  // Animação dos dots
  const dotVariants = {
    animate: {
      scale: [1, 1.3, 1],
      opacity: [0.4, 1, 0.4],
      transition: {
        duration: 1.5,
        repeat: Infinity,
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background">
      {/* Background decorativo */}
      <div className="absolute inset-0 overflow-hidden">
        {/* Gradientes de fundo */}
        <div className="absolute -top-1/2 -left-1/2 w-full h-full bg-gradient-to-br from-primary/5 via-transparent to-transparent rounded-full blur-3xl"></div>
        <div className="absolute -bottom-1/2 -right-1/2 w-full h-full bg-gradient-to-tl from-primary/3 via-transparent to-transparent rounded-full blur-3xl"></div>
        
        {/* Grid pattern sutil */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:50px_50px] opacity-20"></div>
      </div>

      {/* Elementos flutuantes decorativos */}
      <motion.div 
        className="absolute top-1/4 left-1/4 opacity-10"
        variants={floatingVariants}
        animate="animate"
      >
        <Activity className="h-6 w-6 text-primary" />
      </motion.div>
      
      <motion.div 
        className="absolute top-3/4 right-1/4 opacity-10"
        variants={floatingVariants}
        animate="animate"
        style={{ animationDelay: '1s' }}
      >
        <Shield className="h-5 w-5 text-primary" />
      </motion.div>

      <motion.div 
        className="absolute top-1/2 left-1/6 opacity-10"
        variants={floatingVariants}
        animate="animate"
        style={{ animationDelay: '2s' }}
      >
        <Zap className="h-4 w-4 text-primary" />
      </motion.div>

      <motion.div 
        className="absolute bottom-1/4 left-3/4 opacity-10"
        variants={floatingVariants}
        animate="animate"
        style={{ animationDelay: '0.5s' }}
      >
        <Database className="h-5 w-5 text-primary" />
      </motion.div>

      {/* Conteúdo principal */}
      <div className="relative z-10 flex flex-col items-center space-y-8 max-w-md w-full px-6">
        {/* Logo principal */}
        <motion.div
          className="relative flex flex-col items-center"
          variants={logoVariants}
          initial="initial"
          animate="animate"
        >
          {/* Círculos de fundo animados */}
          <motion.div
            className="absolute inset-0 w-24 h-24 rounded-full bg-primary/10 blur-xl"
            variants={pulseVariants}
            animate="animate"
          />
          
          <motion.div
            className="absolute inset-0 w-20 h-20 rounded-full bg-primary/5 blur-lg"
            variants={pulseVariants}
            animate="animate"
            style={{ animationDelay: '0.5s' }}
          />

          {/* Logo container */}
          <div className="relative w-16 h-16 bg-gradient-to-br from-primary via-primary/90 to-primary/70 rounded-2xl flex items-center justify-center shadow-2xl">
            <motion.div
              // variants={spinVariants}
              animate="animate"
            >
              <Icon className="h-8 w-8 text-primary-foreground" />
            </motion.div>
          </div>

          {/* Texto da marca */}
          <motion.div 
            className="mt-6 text-center"
            variants={textVariants}
            initial="initial"
            animate="animate"
          >
            <h1 className="text-3xl font-bold bg-gradient-to-r from-primary via-primary/90 to-primary/80 bg-clip-text text-transparent">
              <NameApp />
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Sistema de Gerenciamento</p>
          </motion.div>
        </motion.div>

        {/* Spinner e status */}
        <motion.div
          className="flex flex-col items-center space-y-4 w-full"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6, duration: 0.4 }}
        >
          {/* Spinner customizado */}
          <div className="relative">
            <motion.div
              className="w-8 h-8 border-2 border-primary/20 border-t-primary rounded-full"
              animate={{ rotate: 360 }}
              transition={{ 
                duration: 1,
                repeat: Infinity,
                ease: "linear"
              }}
            />
            
            {/* Dots orbitais */}
            <motion.div
              className="absolute inset-0 flex items-center justify-center"
              animate={{ rotate: -360 }}
              transition={{ 
                duration: 3,
                repeat: Infinity,
                ease: "linear"
              }}
            >
              <div className="w-12 h-12 relative">
                <motion.div 
                  className="absolute top-0 left-1/2 w-1 h-1 bg-primary rounded-full -translate-x-1/2"
                  variants={dotVariants}
                  animate="animate"
                />
                <motion.div 
                  className="absolute bottom-0 left-1/2 w-1 h-1 bg-primary rounded-full -translate-x-1/2"
                  variants={dotVariants}
                  animate="animate"
                  style={{ animationDelay: '0.5s' }}
                />
                <motion.div 
                  className="absolute top-1/2 left-0 w-1 h-1 bg-primary rounded-full -translate-y-1/2"
                  variants={dotVariants}
                  animate="animate"
                  style={{ animationDelay: '0.25s' }}
                />
                <motion.div 
                  className="absolute top-1/2 right-0 w-1 h-1 bg-primary rounded-full -translate-y-1/2"
                  variants={dotVariants}
                  animate="animate"
                  style={{ animationDelay: '0.75s' }}
                />
              </div>
            </motion.div>
          </div>

          {/* Mensagem de status */}
          <motion.div
            className="text-center space-y-2"
            key={message || messages[0]}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <p className="text-sm font-medium text-foreground">
              {message || messages[0]}
            </p>
            
            {/* Dots animados */}
            <div className="flex items-center justify-center space-x-1">
              {[0, 1, 2].map((i) => (
                <motion.div
                  key={i}
                  className="w-1 h-1 bg-muted-foreground rounded-full"
                  animate={{ 
                    opacity: [0.3, 1, 0.3],
                    scale: [1, 1.2, 1]
                  }}
                  transition={{
                    duration: 1.2,
                    repeat: Infinity,
                    delay: i * 0.2,
                    ease: "easeInOut"
                  }}
                />
              ))}
            </div>
          </motion.div>

          {/* Barra de progresso (opcional) */}
          {showProgress && (
            <motion.div
              className="w-full max-w-xs space-y-2"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.8, duration: 0.3 }}
            >
              <Progress 
                value={progress || 0} 
                className="h-2"
              />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Carregando</span>
                <span>{progress || 0}%</span>
              </div>
            </motion.div>
          )}
        </motion.div>

        {/* Informações do sistema */}
        <motion.div
          className="text-center space-y-1 opacity-60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.6 }}
          transition={{ delay: 1, duration: 0.5 }}
        >
          <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <span>Sistema Seguro</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {new Date().getFullYear()} <NameApp/>
          </p>
        </motion.div>
      </div>
    </div>
  );
}