// src/app/admin/mission-reports/page.tsx
'use client';

import { useEffect, useState, useCallback } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, getDocs, doc, updateDoc, Timestamp, where } from 'firebase/firestore';
import { MissionReport } from '@/types';
import { useNotification } from '@/components/Notification';
import { useAuth } from '@/context/AuthContext';
import Link from 'next/link';
import { MdCheckCircle, MdCancel, MdPrint, MdArrowBack, MdOutlineAssignmentReturn } from 'react-icons/md'; // Adicionado MdOutlineAssignmentReturn
import { useRouter } from 'next/navigation'; // Importa useRouter
import { LoadingScreen } from '@/components/loading/LoadingScreen';

export default function AdminMissionReportsPage() {
  const [reports, setReports] = useState<MissionReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [showRejectionModal, setShowRejectionModal] = useState(false);
  const [currentReportIdForRejection, setCurrentReportIdForRejection] = useState<string | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');
  const { addNotification } = useNotification();
  const { user, role } = useAuth(); // Obtém o papel do usuário logado
  const router = useRouter(); // Inicializa o useRouter

  // Verifica se o usuário logado tem permissão de estoquista ou admin
  const isEstoquistaOrAdmin = useCallback(() => {
    return role === 'estoquista' || role === 'admin' || role === 'granadmin';
  }, [role]);

  // Fetches mission reports based on the current filter status
  const fetchReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Nota: orderBy pode exigir a criação de índices no Firestore.
      // Para evitar erros, garanta que os índices estão configurados ou remova o orderBy aqui
      // e ordene os dados no lado do cliente, se a performance permitir.
      let q = query(collection(db, 'missionReports'), orderBy('createdAt', 'desc'));

      // Apply status filter if not 'all'
      if (filterStatus !== 'all') {
        q = query(q, where('status', '==', filterStatus));
      }

      const querySnapshot = await getDocs(q);
      const reportsList: MissionReport[] = querySnapshot.docs.map(doc => {
        const data = doc.data();
        // Robust data mapping with fallbacks for missing fields
        const report: MissionReport = {
          id: doc.id, // O ID do documento do Firestore é sempre uma string
          missionName: data.missionName || 'Nome da Missão Desconhecido',
          reporterId: data.reporterId || 'desconhecido',
          reporterName: data.reporterName || 'Usuário Desconhecido',
          reporterEmail: data.reporterEmail || 'N/A',

          missionDate: data.missionDate instanceof Timestamp ? data.missionDate : Timestamp.fromDate(new Date()),
          startTime: data.startTime || '',
          endTime: data.endTime || '',

          vehicleUsed: typeof data.vehicleUsed === 'boolean' ? data.vehicleUsed : false,
          vehicleType: data.vehicleType || undefined,
          vehiclePlate: data.vehiclePlate || undefined,
          initialMileage: typeof data.initialMileage === 'number' ? data.initialMileage : undefined,
          finalMileage: typeof data.finalMileage === 'number' ? data.finalMileage : undefined,

          // Garante que usedItems e unusedItems sejam arrays, mesmo que vazios
          usedItems: Array.isArray(data.usedItems) ? data.usedItems : [],
          unusedItems: Array.isArray(data.unusedItems) ? data.unusedItems : [],
          notes: data.notes || undefined,
          status: data.status || 'pending',

          // Garante que timestamps sejam tratados corretamente ou tenham um fallback
          createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : (typeof data.createdAt === 'number' ? data.createdAt : Date.now()),
          updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : (typeof data.updatedAt === 'number' ? data.updatedAt : Date.now()),

          approvedBy: data.approvedBy || undefined,
          rejectedBy: data.rejectedBy || undefined,
          rejectionReason: data.rejectionReason || undefined,
        };
        return report;
      });
      setReports(reportsList);
    } catch (err: any) {
      console.error("Erro ao buscar relatórios de missão:", err);
      addNotification("Erro ao carregar relatórios. Por favor, tente novamente.", 'error');
      setError('Não foi possível carregar os relatórios. Verifique sua conexão ou tente novamente.');
    } finally {
      setLoading(false);
    }
  }, [filterStatus, addNotification]); // filterStatus e addNotification são dependências

  // Re-fetch reports whenever the filter status changes
  useEffect(() => {
    fetchReports();
  }, [fetchReports]); // fetchReports agora é uma dependência estável

  // Handles updating the status of a mission report
  const handleUpdateStatus = async (reportId: string, newStatus: 'pending' | 'approved' | 'rejected', rejectionReason?: string) => {
    if (!user) {
      addNotification('Você precisa estar logado para alterar o status de um relatório.', 'error');
      return;
    }

    try {
      const reportRef = doc(db, 'missionReports', reportId);
      const updateData: { status: MissionReport['status']; updatedAt: number; approvedBy?: string | null; rejectedBy?: string | null; rejectionReason?: string | null; } = {
        status: newStatus,
        updatedAt: Date.now(),
      };

      // Set approval/rejection details based on the new status
      const approverRejecterName = user.displayName || user.matricula || user.email; // Usa matricula como fallback para nome

      if (newStatus === 'approved') {
        updateData.approvedBy = approverRejecterName;
        updateData.rejectedBy = null;
        updateData.rejectionReason = null;
      } else if (newStatus === 'rejected') {
        updateData.rejectedBy = approverRejecterName;
        updateData.approvedBy = null;
        updateData.rejectionReason = rejectionReason || 'Não especificado.'; // Use provided reason or default
      } else if (newStatus === 'pending') {
        updateData.approvedBy = null;
        updateData.rejectedBy = null;
        updateData.rejectionReason = null;
      }

      await updateDoc(reportRef, updateData); // Update the document in Firestore
      addNotification(`Status do relatório atualizado para ${newStatus}.`, 'success');
      fetchReports(); // Reload reports to reflect the change
      setShowRejectionModal(false); // Close modal after update
      setRejectionReasonInput(''); // Clear input
    } catch (err: any) {
      console.error("Erro ao atualizar status do relatório:", err);
      addNotification('Erro ao atualizar status do relatório. Por favor, tente novamente.', 'error');
    }
  };

  // Prepares to show the rejection modal
  const promptForRejectionReason = (reportId: string) => {
    setCurrentReportIdForRejection(reportId);
    setRejectionReasonInput(''); // Clear previous input
    setShowRejectionModal(true);
  };

  // Confirms rejection with the provided reason
  const confirmRejection = () => {
    if (currentReportIdForRejection && rejectionReasonInput.trim()) {
      handleUpdateStatus(currentReportIdForRejection, 'rejected', rejectionReasonInput.trim());
    } else {
      addNotification('Por favor, insira um motivo para a rejeição.', 'warning');
    }
  };

  // Handles printing the mission report (for PDF download or physical print)
  const handlePrintReport = (report: MissionReport) => {
    // Construct the HTML content for printing with enhanced styling
    let printableContent = `
      <div style="font-family: 'Inter', sans-serif; padding: 20px; color: #333; line-height: 1.6;">
        <h1 style="text-align: center; color: #2c3e50; margin-bottom: 10px; font-size: 24px; border-bottom: 2px solid #ccc; padding-bottom: 10px;">
          Relatório de Missão: <span style="color: #3498db;">${report.missionName}</span>
        </h1>
        <p style="text-align: center; color: #7f8c8d; font-size: 13px; margin-bottom: 20px;">Gerado em: ${new Date().toLocaleString('pt-BR')}</p>
        
        <div style="background-color: #f8f8f8; border: 1px solid #e0e0e0; border-radius: 8px; padding: 15px; margin-bottom: 20px;">
          <h2 style="color: #2980b9; font-size: 18px; margin-bottom: 10px; border-bottom: 1px dashed #c0c0c0; padding-bottom: 5px;">Informações Gerais</h2>
          <p><strong>Enviado por:</strong> ${report.reporterName || 'N/A'} (${report.reporterEmail || 'N/A'})</p>
          <p><strong>Enviado em:</strong> ${new Date(report.createdAt).toLocaleString('pt-BR')}</p>
          ${report.missionDate && typeof report.missionDate.toDate === 'function' ? `<p><strong>Data da Missão:</strong> ${report.missionDate.toDate().toLocaleDateString('pt-BR')}</p>` : ''}
          ${report.startTime && report.endTime ? `<p><strong>Horário:</strong> ${report.startTime} - ${report.endTime}</p>` : ''}
        </div>
    `;

    if (report.vehicleUsed) {
      printableContent += `
        <div style="background-color: #f8f8f8; border: 1px solid #e0e0e0; border-radius: 8px; padding: 15px; margin-bottom: 20px;">
          <h2 style="color: #2980b9; font-size: 18px; margin-top: 0; margin-bottom: 10px; border-bottom: 1px dashed #c0c0c0; padding-bottom: 5px;">Detalhes do Veículo</h2>
          <p><strong>Tipo:</strong> ${report.vehicleType || 'N/A'}</p>
          <p><strong>Placa:</strong> ${report.vehiclePlate || 'N/A'}</p>
          <p><strong>Quilometragem:</strong> ${report.initialMileage !== undefined ? report.initialMileage : 'N/A'} km - ${report.finalMileage !== undefined ? report.finalMileage : 'N/A'} km</p>
        </div>
      `;
    }

    if (report.notes) {
      printableContent += `
        <div style="background-color: #f8f8f8; border: 1px solid #e0e0e0; border-radius: 8px; padding: 15px; margin-bottom: 20px;">
          <h2 style="color: #2980b9; font-size: 18px; margin-top: 0; margin-bottom: 10px; border-bottom: 1px dashed #c0c0c0; padding-bottom: 5px;">Observações</h2>
          <p style="white-space: pre-wrap; background-color: #ffffff; border: 1px solid #e9e9e9; padding: 10px; border-radius: 5px;">${report.notes}</p>
        </div>
      `;
    }

    printableContent += `
      <div style="background-color: #f8f8f8; border: 1px solid #e0e0e0; border-radius: 8px; padding: 15px; margin-bottom: 20px;">
        <h2 style="color: #2980b9; font-size: 18px; margin-top: 0; margin-bottom: 10px; border-bottom: 1px dashed #c0c0c0; padding-bottom: 5px;">Itens Utilizados</h2>
        ${report.usedItems && report.usedItems.length > 0 ? `
          <ul style="list-style: none; padding: 0; margin: 0;">
            ${report.usedItems.map((item, index) => `
              <li style="padding: 8px 0; border-bottom: 1px dotted #e0e0e0; ${index % 2 === 0 ? 'background-color: #fdfdfd;' : 'background-color: #f5f5f5;'}">
                &bull; ${item.productName} (<span style="font-size: 12px; color: #888;">${item.sku || 'N/A'}</span>) - <strong>${item.quantity} ${item.unit || 'unidades'}</strong>
              </li>
            `).join('')}
          </ul>
        ` : `<p style="color: #7f8c8d;">Nenhum item utilizado registrado.</p>`}
      </div>
    `;

    printableContent += `
      <div style="background-color: #f8f8f8; border: 1px solid #e0e0e0; border-radius: 8px; padding: 15px; margin-bottom: 20px;">
        <h2 style="color: #2980b9; font-size: 18px; margin-top: 0; margin-bottom: 10px; border-bottom: 1px dashed #c0c0c0; padding-bottom: 5px;">Itens Não Utilizados</h2>
        ${report.unusedItems && report.unusedItems.length > 0 ? `
          <ul style="list-style: none; padding: 0; margin: 0;">
            ${report.unusedItems.map((item, index) => `
              <li style="padding: 8px 0; border-bottom: 1px dotted #e0e0e0; ${index % 2 === 0 ? 'background-color: #fdfdfd;' : 'background-color: #f5f5f5;'}">
                &bull; ${item.productName} (<span style="font-size: 12px; color: #888;">${item.sku || 'N/A'}</span>) - <strong>${item.quantity} ${item.unit || 'unidades'}</strong>
              </li>
            `).join('')}
          </ul>
        ` : `<p style="color: #7f8c8d;">Nenhum item não utilizado registrado.</p>`}
      </div>
    `;

    // Determine status color for the printable content
    let statusColor = '#333';
    switch (report.status) {
      case 'pending': statusColor = '#f39c12'; break; // Orange
      case 'approved': statusColor = '#27ae60'; break; // Green
      case 'rejected': statusColor = '#e74c3c'; break; // Red
    }

    printableContent += `
      <div style="background-color: #f8f8f8; border: 1px solid #e0e0e0; border-radius: 8px; padding: 15px; margin-bottom: 20px;">
        <h2 style="color: #2980b9; font-size: 18px; margin-top: 0; margin-bottom: 10px; border-bottom: 1px dashed #c0c0c0; padding-bottom: 5px;">Status do Relatório</h2>
        <p><strong>Status:</strong> <span style="color: ${statusColor}; font-weight: bold; text-transform: uppercase;">${report.status}</span></p>
        ${report.updatedAt ? `<p><strong>Última atualização:</strong> ${new Date(report.updatedAt).toLocaleString('pt-BR')}</p>` : ''}
        ${report.status === 'approved' && report.approvedBy ? `<p><strong>Aprovado por:</strong> ${report.approvedBy}</p>` : ''}
        ${report.status === 'rejected' && report.rejectedBy ? `<p><strong>Rejeitado por:</strong> ${report.rejectedBy}</p>` : ''}
        ${report.status === 'rejected' && report.rejectionReason ? `<p><strong>Motivo da Rejeição:</strong> ${report.rejectionReason}</p>` : ''}
      </div>
    `;

    printableContent += `</div>`; // Close the main div

    // Open a new window and write the content for printing
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Relatório de Missão - ${report.missionName}</title>
          <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
          <style>
            body { font-family: 'Inter', sans-serif; margin: 0; padding: 0; color: #333; line-height: 1.6; }
            h1, h2, h3, h4, h5, h6 { font-family: 'Inter', sans-serif; }
            strong { font-weight: 600; }
            /* Estilos para impressão */
            @media print {
                body {
                    margin: 10mm; /* Margens para impressão */
                }
                div {
                    page-break-inside: avoid; /* Evita quebrar divs grandes entre páginas */
                }
                h1, h2 {
                    page-break-after: avoid; /* Evita quebrar títulos */
                }
            }
          </style>
        </head>
        <body>
          ${printableContent}
        </body>
        </html>
      `);
      printWindow.document.close();
      printWindow.focus();
      printWindow.print(); // Trigger the print dialog
      addNotification('A janela de impressão foi aberta. Você pode salvar como PDF.', 'success');
    } else {
      addNotification('Não foi possível abrir a janela de impressão. Por favor, desative o bloqueador de pop-ups.', 'error');
    }
  };

  // NEW: Handler to register unused items to stock
  const handleRegisterUnusedItems = (report: MissionReport) => {
    if (!report.unusedItems || report.unusedItems.length === 0) {
      addNotification('Este relatório não possui itens não utilizados para registrar.', 'warning');
      return;
    }

    try {
      // Stringify the unusedItems array to pass it as a query parameter
      // Each item should ideally be simplified if it contains complex objects or functions
      const simplifiedUnusedItems = report.unusedItems.map(item => ({
        productId: item.productId,
        productName: item.productName,
        quantity: item.quantity,
        unit: item.unit,
        sku: item.sku,
      }));
      // Encode the JSON string to be URL-safe
      const encodedUnusedItems = encodeURIComponent(JSON.stringify(simplifiedUnusedItems));

      // Navigate to the Add Stock Movement page with the pre-filled data
      router.push(`/stock-movements/add?unusedItems=${encodedUnusedItems}&missionReportId=${report.id}`);
    } catch (e) {
      console.error("Erro ao preparar dados para registro de itens não utilizados:", e);
      addNotification("Ocorreu um erro ao preparar o formulário de retorno de itens. Tente novamente.", 'error');
    }
  };


  // Determines the Tailwind CSS classes for status badges
  const getStatusColor = (status: MissionReport['status']) => {
    switch (status) {
      case 'pending': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-800 dark:text-yellow-100';
      case 'approved': return 'bg-green-100 text-green-800 dark:bg-green-800 dark:text-green-100';
      case 'rejected': return 'bg-red-100 text-red-800 dark:bg-red-800 dark:text-red-100';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';
    }
  };

  // Tailwind CSS classes for consistent styling
  const sectionTitleClass = "text-lg font-semibold text-gray-700 dark:text-gray-300 mb-2";
  const detailTextClass = "text-sm text-gray-600 dark:text-gray-400";
  const itemListItemClass = "text-sm text-gray-800 dark:text-gray-200";
  const buttonBaseClass = "inline-flex items-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2";

  return (
    // ProtectedRoute ensures only 'admin' or 'estoquista' roles can access
    <ProtectedRoute allowedRoles={['admin', 'estoquista', 'granadmin']}>
      <div className="min-h-screen bg-gray-100 dark:bg-gray-950 p-4 sm:p-6 md:p-8">
        <div className="max-w-5xl mx-auto">
          {/* Page Header */}
          <div className="flex items-center justify-between mb-6 flex-col sm:flex-row text-center sm:text-left">
            <h1 className="text-2xl md:text-3xl text-gray-800 dark:text-white font-bold mb-4 sm:mb-0">
              <Link href="/dashboard" className="text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 mr-3 transition-colors duration-150" title="Voltar ao Dashboard">
                <MdArrowBack size={28} />
              </Link>
              Revisar Relatórios de Missão
            </h1>
          </div>

          {/* Filter Control */}
          <div className="mb-6 flex justify-center items-center">
            <label htmlFor="filterStatus" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mr-2">Filtrar por Status:</label>
            <select
              id="filterStatus"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | 'pending' | 'approved' | 'rejected')}
              className="mt-1 block w-auto px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            >
              <option value="all">Todos</option>
              <option value="pending">Pendentes</option>
              <option value="approved">Aprovados</option>
              <option value="rejected">Rejeitados</option>
            </select>
          </div>

          {/* Conditional Rendering: Loading, Error, No Reports, or Reports List */}
          {loading ? (
            <LoadingScreen type='data' message="Carregando" />
          ) : error ? (
            <div className="bg-red-100 border border-red-400 text-red-700 dark:bg-red-900 dark:text-red-300 px-4 py-3 rounded relative mb-4 text-center">
              {error}
            </div>
          ) : reports.length === 0 ? (
            <p className="text-gray-600 dark:text-gray-400 text-center py-8">
              Nenhum relatório de missão encontrado para o status selecionado.
            </p>
          ) : (
            <div className="space-y-6">
              {reports.map((report) => (
                <div key={report.id} className="bg-white dark:bg-gray-900 p-6 rounded-lg shadow-lg border-l-4 border-indigo-500">
                  {/* Report Header (Mission Name, Reporter, Status) */}
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{report.missionName}</h2>
                      <p className={detailTextClass}>Enviado por: {report.reporterName} ({report.reporterEmail})</p>
                      <p className={detailTextClass}>Em: {new Date(report.createdAt).toLocaleString('pt-BR')}</p>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(report.status)}`}>
                      {report.status.toUpperCase()}
                    </span>
                  </div>

                  {/* Mission Date & Time Details */}
                  <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-md mb-4 shadow-sm">
                    <h3 className={sectionTitleClass}>Detalhes da Missão</h3>
                    {report.missionDate && typeof report.missionDate.toDate === 'function' && (
                      <p className={detailTextClass}>
                        Data da Missão: {report.missionDate.toDate().toLocaleDateString('pt-BR')}
                      </p>
                    )}
                    {report.startTime && report.endTime && (
                      <>
                        <p className={detailTextClass}>Horário de Início: {report.startTime}</p>
                        <p className={detailTextClass}>Horário de Término: {report.endTime}</p>
                      </>
                    )}
                  </div>

                  {/* Vehicle Details Section (conditionally rendered) */}
                  {report.vehicleUsed && (
                    <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-md mb-4 shadow-sm">
                      <h3 className={sectionTitleClass}>Detalhes do Veículo</h3>
                      <p className={detailTextClass}>Tipo: {report.vehicleType || 'N/A'}</p>
                      <p className={detailTextClass}>Placa: {report.vehiclePlate || 'N/A'}</p>
                      <p className={detailTextClass}>
                        Quilometragem: {report.initialMileage !== undefined ? report.initialMileage : 'N/A'} km - {report.finalMileage !== undefined ? report.finalMileage : 'N/A'} km
                      </p>
                    </div>
                  )}

                  {/* Notes Section (conditionally rendered) */}
                  {report.notes && (
                    <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-md mb-4 shadow-sm">
                      <h3 className={sectionTitleClass}>Observações</h3>
                      <p className={`${detailTextClass} italic`}>{report.notes}</p>
                    </div>
                  )}

                  {/* Used and Unused Items Sections */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-md shadow-sm">
                      <h3 className={sectionTitleClass}>Itens Utilizados</h3>
                      {report.usedItems && report.usedItems.length === 0 ? (
                        <p className={detailTextClass}>Nenhum item utilizado registrado.</p>
                      ) : (
                        <ul className="list-disc list-inside space-y-1">
                          {report.usedItems && report.usedItems.map((item, index) => (
                            <li key={index} className={itemListItemClass}>
                              {item.productName} ({item.sku || 'N/A'}) - <span className="font-semibold">{item.quantity} {item.unit || 'unidades'}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-md shadow-sm">
                      <h3 className={sectionTitleClass}>Itens Não Utilizados</h3>
                      {report.unusedItems && report.unusedItems.length === 0 ? (
                        <p className={detailTextClass}>Nenhum item não utilizado registrado.</p>
                      ) : (
                        <ul className="list-disc list-inside space-y-1">
                          {report.unusedItems && report.unusedItems.map((item, index) => (
                            <li key={index} className={itemListItemClass}>
                              {item.productName} ({item.sku || 'N/A'}) - <span className="font-semibold">{item.quantity} {item.unit || 'unidades'}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons (Approve, Reject, Print, Register Unused Items) */}
                  <div className="mt-4 flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-2 justify-end">
                    {report.status === 'pending' && report.id && ( // Adicionado verificação report.id
                      <>
                        <button
                          onClick={() => handleUpdateStatus(report.id!, 'approved')} // Adicionado asserção de não-nulo
                          className={`${buttonBaseClass} text-white bg-green-600 hover:bg-green-700 focus:ring-green-500`}
                          title="Aprovar Relatório"
                        >
                          <MdCheckCircle className="mr-2" size={20} /> Aprovar
                        </button>
                        <button
                          onClick={() => promptForRejectionReason(report.id!)} // Adicionado asserção de não-nulo
                          className={`${buttonBaseClass} text-white bg-red-600 hover:bg-red-700 focus:ring-red-500`}
                          title="Rejeitar Relatório"
                        >
                          <MdCancel className="mr-2" size={20} /> Rejeitar
                        </button>
                      </>
                    )}
                    {/* NEW: Button to register unused items to stock (visible only for estoquista/admin on APPROVED reports) */}
                    {report.status === 'approved' && report.id && isEstoquistaOrAdmin() && report.unusedItems && report.unusedItems.length > 0 && (
                      <button
                        hidden
                        disabled
                        // onClick={() => handleRegisterUnusedItems(report)}
                        className={`${buttonBaseClass} text-white bg-purple-600 hover:bg-purple-700 focus:ring-purple-500`}
                        title="Registrar Itens Não Utilizados de Volta ao Estoque"
                      >
                        <MdOutlineAssignmentReturn className="mr-2" size={20} /> Registrar Retorno de Itens
                      </button>
                    )}
                    <button
                      onClick={() => handlePrintReport(report)}
                      className={`${buttonBaseClass} text-white bg-blue-600 hover:bg-blue-700 focus:ring-blue-500`}
                      title="Imprimir Relatório (para PDF ou Impressora)"
                    >
                      <MdPrint className="mr-2" size={20} /> Imprimir Relatório
                    </button>
                  </div>

                  {/* Last updated information */}
                  {report.updatedAt && (
                    <p className="text-right text-xs text-gray-500 dark:text-gray-400 mt-3">
                      Última atualização: {new Date(report.updatedAt).toLocaleString('pt-BR')}
                      {report.status === 'approved' && report.approvedBy && ` (Aprovado por: ${report.approvedBy})`}
                      {report.status === 'rejected' && report.rejectedBy && ` (Rejeitado por: ${report.rejectedBy})`}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Rejection Reason Modal */}
          {showRejectionModal && (
            <div className="fixed inset-0 bg-gray-600 bg-opacity-50 flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-xl w-full max-w-md">
                <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">Motivo da Rejeição</h3>
                <textarea
                  className="w-full p-3 border border-gray-300 dark:border-gray-600 rounded-md mb-4 focus:ring-blue-500 focus:border-blue-500 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white"
                  rows={4}
                  placeholder="Por favor, insira o motivo da rejeição..."
                  value={rejectionReasonInput}
                  onChange={(e) => setRejectionReasonInput(e.target.value)}
                ></textarea>
                <div className="flex justify-end space-x-3">
                  <button
                    onClick={() => setShowRejectionModal(false)}
                    className={`${buttonBaseClass} text-gray-700 bg-gray-200 hover:bg-gray-300 dark:bg-gray-600 dark:text-gray-200 dark:hover:bg-gray-500 focus:ring-gray-500`}
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={confirmRejection}
                    className={`${buttonBaseClass} text-white bg-red-600 hover:bg-red-700 focus:ring-red-500`}
                  >
                    Confirmar Rejeição
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </ProtectedRoute>
  );
}
