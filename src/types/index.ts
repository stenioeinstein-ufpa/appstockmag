// src/types/index.ts

import { Timestamp } from 'firebase/firestore'; // Garante que Timestamp está importado

// --- Tipos de Usuário e Autenticação ---

/**
 * Define os possíveis papéis (roles) de um usuário no sistema.
 */
export type UserRole = 'admin' | 'tecnico' | 'estoquista' | 'visualizador' | 'pendente' | 'granadmin';

/**
 * Interface para representar um usuário no sistema, com seus dados de perfil e papel.
 */
export interface User {
  uid: string; // ID único do usuário do Firebase Auth
  email: string | null; // E-mail do usuário
  displayName: string | null; // Nome de exibição do usuário
  role: UserRole; // Papel do usuário no sistema
  matricula: string; // Matrícula do usuário
  jobTitle?: string; // Cargo/Título profissional (opcional)
  createdAt: number; // Timestamp de criação do usuário (em milissegundos)
  lastLoginAt: number; // Timestamp do último login do usuário (em milissegundos)
}

/**
 * Interface para Logs de Auditoria.
 * Registra ações importantes realizadas no sistema.
 */
export interface AuditLog {
  id?: string; // ID do documento no Firestore (opcional ao criar, presente ao ler)
  timestamp: Timestamp; // Data e hora da ação (Firebase Timestamp para consistência do servidor)
  userId: string; // ID do usuário que realizou a ação
  userName?: string; // Nome de exibição do usuário (pode ser inferido ou logado)
  userEmail: string; // E-mail do usuário que realizou a ação
  action: string; // Descrição da ação realizada (ex: 'user_login', 'product_created')
  targetId?: string; // ID do item ou entidade afetada pela ação (opcional)
  details?: Record<string, any>; // Objeto com detalhes adicionais da ação
}

// --- Tipos de Produtos ---

/**
 * Interface para representar um produto no inventário.
 */
export interface Product {
  id: string; // ID único do produto
  name: string; // Nome do produto
  sku: string; // Unidade de Manutenção de Estoque (Stock Keeping Unit) - único
  currentStock: number; // Quantidade atual em estoque
  minStockLevel: number; // Nível mínimo de estoque para alerta
  unitOfMeasure: string; // Unidade de medida (ex: 'un', 'kg', 'litros')
  description?: string; // Descrição detalhada do produto (opcional)
  supplier?: string; // Fornecedor do produto (opcional)
  price: number; // Preço de custo ou venda do produto
  pricePerUnit?: number; // Preço por unidade, se aplicável (opcional)
  location?: string; // Localização física no estoque (opcional)
  imageUrl?: string; // URL da imagem do produto (opcional)
  createdAt: Timestamp; // Data de criação do registro do produto (Firestore Timestamp)
  updatedAt: Timestamp; // Data da última atualização do registro do produto (Firestore Timestamp)
}

// --- Tipos de Movimentação de Estoque ---

/**
 * Interface para registrar uma movimentação de estoque (entrada ou saída).
 */

export interface StockMovement {
  id: string; // ID único da movimentação
  productId: string; // ID do produto envolvido na movimentação
  productName: string; // Nome do produto no momento da movimentação
  productSku: string; // SKU do produto no momento da movimentação
  type: 'entrada' | 'saida'; // Tipo de movimentação: 'entrada' (adição) ou 'saida' (remoção)
  quantity: number; // Quantidade de itens movimentados
  timestamp: Date; // Data e hora da movimentação (objeto Date para manipulação no frontend)
  reason: string | null; // Razão para a movimentação (ex: 'initial_stock', 'purchase_entry', 'mission_use')
  notes: string | null; // Notas adicionais sobre a movimentação (opcional)
  responsibleUser: string; // UID do usuário responsável pela movimentação
  responsibleUserName: string; // Nome do usuário responsável pela movimentação
  supplierName?: string | null; // Nome do fornecedor (opcional, para entradas)
  originLocation?: string | null; // Local de origem (opcional, para saídas)
  customerName?: string | null; // Nome do cliente (opcional, para saídas)
  destinationLocation?: string | null; // Local de destino (opcional, para entradas ou transferências)
  missionReportId?: string | null;
  operationReference?: string | null; // Adicione esta linha
  lotNumber?: string | null; // Número do lote (opcional)
  expirationDate?: Timestamp | null;  // Data de expiração do item movimentado (opcional)
}
// --- Tipos de Relatórios de Missão ---

/**
 * Interface para um item de produto dentro de um relatório de missão.
 */
export interface MissionReportItem {
  productId: string; // ID do produto
  productName: string; // Nome do produto
  sku: string | null | undefined; // SKU do produto (opcional)
  quantity: number; // Quantidade utilizada/não utilizada
  unit: string; // Unidade de medida do item
}

/**
 * Define os possíveis status de um relatório de missão.
 */
export type MissionReportStatus = 'pending' | 'approved' | 'rejected';

/**
 * Interface para um Relatório de Missão.
 * Detalha as atividades e o uso de recursos em uma missão.
 */
export interface MissionReport {
  id?: string; // ID do documento no Firestore (opcional ao criar, presente ao ler)
  missionName: string; // Nome ou título da missão
  reporterId: string; // UID do usuário que enviou o relatório
  reporterName?: string; // Nome do usuário que enviou o relatório (opcional)
  reporterEmail?: string; // E-mail do usuário que enviou o relatório (opcional)
  
  missionDate: Timestamp; // Data da missão (Firestore Timestamp)
  startTime: string; // Horário de início da missão (formato "HH:MM")
  endTime: string; // Horário de término da missão (formato "HH:MM")

  vehicleUsed: boolean; // Indica se um veículo foi utilizado na missão
  vehicleType?: string | null; // Tipo de veículo (ex: 'Carro', 'Moto'), nulo se não usado
  vehiclePlate?: string | null; // Placa do veículo, nulo se não usado
  initialMileage?: number | null; // Quilometragem inicial do veículo, nulo se não usado
  finalMileage?: number | null; // Quilometragem final do veículo, nulo se não usado

  usedItems: MissionReportItem[]; // Lista de itens utilizados na missão
  unusedItems: MissionReportItem[]; // Lista de itens levados mas não utilizados na missão
  notes?: string; // Observações adicionais sobre a missão (opcional)
  status: MissionReportStatus; // Status atual do relatório ('pending', 'approved', 'rejected')
  createdAt: number; // Timestamp de criação do relatório (em milissegundos)
  updatedAt: number; // Timestamp da última atualização do relatório (em milissegundos)
  approvedAt?: number; // Timestamp de aprovação (opcional)
  approvedBy?: string; // UID do usuário que aprovou (opcional)
  rejectedBy?: string; // UID do usuário que rejeitou (opcional)
  rejectionReason?: string; // Motivo da rejeição (opcional)
}

// --- Outros Tipos ---

/**
 * Interface para representar um Cargo/Título profissional.
 */
export interface JobTitle {
  id?: string; // ID do documento no Firestore (opcional ao criar, presente ao ler)
  name: string; // Nome do cargo (ex: 'Técnico de Rede', 'Supervisor de Estoque')
  description?: string; // Descrição opcional do cargo
  createdAt: number; // Timestamp de criação
  updatedAt?: number; // Timestamp de última atualização (opcional)
}
