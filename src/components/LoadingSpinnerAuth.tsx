import React from 'react';
import { GoShieldLock } from "react-icons/go"; // Ícone de cadeado para autenticação

interface LoadingSpinnerAuthProps {
  size?: 'sm' | 'md' | 'lg' | 'xl'; // Controla o tamanho do spinner e do ícone
  color?: string; // Define a cor do spinner e do ícone (classe Tailwind CSS, ex: 'text-indigo-600')
}

const LoadingSpinnerAuth: React.FC<LoadingSpinnerAuthProps> = ({
  size = 'lg', // Tamanho padrão 'lg', adequado para overlays de tela cheia
  color = 'text-blue-600', // Cor padrão azul, pode ser alterada via prop
}) => {
  // Define as classes Tailwind para o tamanho do anel giratório
  // 'border-current' faz com que a borda herde a cor definida pela classe 'text-...'
  const spinnerRingSizeClasses = {
    sm: 'h-10 w-10 border-2', // Pequeno: ideal para uso discreto em botões ou pequenas áreas
    md: 'h-14 w-14 border-3', // Médio
    lg: 'h-20 w-20 border-4', // Grande (padrão): bom para overlays globais
    xl: 'h-28 w-28 border-4', // Extra Grande: para impacto visual máximo
  };

  // Define as classes Tailwind para o tamanho do ícone de cadeado,
  // para que ele escale proporcionalmente ao spinner.
  const iconSizeClasses = {
    sm: 'text-lg',   // Ícone pequeno
    md: 'text-2xl',  // Ícone médio
    lg: 'text-4xl',  // Ícone grande (padrão)
    xl: 'text-5xl',  // Ícone extra grande
  };

  return (

    <div className="flex justify-center items-center h-screen w-screen  bg-opacity-75 bg-background z-50 fixed inset-0">
      <div className="relative">
      
        <div
          className={`inline-block animate-spin rounded-full border-solid border-current border-r-transparent align-[-0.125em] motion-reduce:animate-[spin_1.5s_linear_infinite] ${spinnerRingSizeClasses[size]} ${color}`}
          role="status" 
        >
          <span className="!absolute !-m-px !h-px !w-px !overflow-hidden !whitespace-nowrap !border-0 !p-0 ![clip:rect(0,0,0,0)]">
            Carregando autenticação...
          </span>
        </div>
        <div className="absolute inset-0 flex justify-center items-center">
          <GoShieldLock className={`${iconSizeClasses[size]} ${color}`} />
        </div>
      </div>
    </div>
  );
};

export default LoadingSpinnerAuth;
