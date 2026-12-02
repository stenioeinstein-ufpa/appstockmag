// src/app/sendings/page.tsx
'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, getDocs, Timestamp, where } from 'firebase/firestore';
import { MissionReport } from '@/types';
import { useNotification } from '@/components/Notification';
import { useAuth } from '@/context/AuthContext';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MdAddCircleOutline, MdPrint, MdEdit, MdArrowBack } from 'react-icons/md'; // Ícones usados: MdPrint para a função de impressão
import { LoadingScreen } from '@/components/loading/LoadingScreen';

// Assuming ONE_HOUR_IN_MS is defined globally or imported correctly
// If not, define it here for completeness:
const ONE_HOUR_IN_MS = 60 * 60 * 1000; // 1 hour in milliseconds

export default function MyMissionReportsPage() {
  const [reports, setReports] = useState<MissionReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { addNotification } = useNotification();
  const { user } = useAuth();
  const router = useRouter();

  // Fetches mission reports for the currently authenticated user
  const fetchMyReports = async () => {
    // If user is not authenticated, set error and stop loading
    if (!user) {
      setError('Usuário não autenticado. Por favor, faça login.');
      setLoading(false);
      return;
    }

    setLoading(true); // Start loading state
    setError(null);   // Clear previous errors
    try {
      // Create a Firestore query to get reports filtered by reporterId and ordered by creation date
      const q = query(
        collection(db, 'missionReports'),
        where('reporterId', '==', user.uid),
        orderBy('createdAt', 'desc')
      );

      const querySnapshot = await getDocs(q); // Execute the query
      // Map Firestore document data to MissionReport type, providing fallbacks for missing fields
      const reportsList: MissionReport[] = querySnapshot.docs.map(doc => {
        const data = doc.data();

        // Explicit type mapping and default values for robustness
        const report: MissionReport = {
          id: doc.id,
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

          usedItems: Array.isArray(data.usedItems) ? data.usedItems : [],
          unusedItems: Array.isArray(data.unusedItems) ? data.unusedItems : [],
          notes: data.notes || undefined,
          status: data.status || 'pending',

          // Convert Timestamp to milliseconds for consistency if needed, otherwise use current time
          createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : (typeof data.createdAt === 'number' ? data.createdAt : Date.now()),
          updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : (typeof data.updatedAt === 'number' ? data.updatedAt : Date.now()),

          approvedBy: data.approvedBy || undefined,
          rejectedBy: data.rejectedBy || undefined,
          rejectionReason: data.rejectionReason || undefined,
        };
        return report;
      });
      setReports(reportsList); // Update state with fetched reports
    } catch (err: any) {
      console.error("Error fetching user's mission reports:", err); // Log error for debugging
      addNotification('Erro ao carregar seus relatórios de missão. Por favor, tente novamente.', 'error');
      setError('Não foi possível carregar seus relatórios. Por favor, verifique sua conexão ou tente novamente mais tarde.');
    } finally {
      setLoading(false); // End loading state
    }
  };

  // Fetch reports when the user state changes (e.g., on initial load or login/logout)
  useEffect(() => {
    if (user) {
      fetchMyReports();
    } else {
      setLoading(false); // If no user, stop loading immediately
    }
  }, [user]);

  // Handles printing the mission report (for PDF download or physical print)
  const handlePrintReport = (report: MissionReport) => {
    // Construct the HTML content for printing
    let printableContent = `
      <div style="font-family: Arial, sans-serif; padding: 20px;">
        <h1 style="text-align: center; color: #333;">Relatório de Missão: ${report.missionName}</h1>
        <p style="text-align: center; color: #666; font-size: 14px;">Gerado em: ${new Date().toLocaleString('pt-BR')}</p>
        <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">

        <h2 style="color: #444; font-size: 18px; margin-bottom: 10px;">Informações Gerais</h2>
        <p><strong>Enviado por:</strong> ${report.reporterName || 'N/A'} (${report.reporterEmail || 'N/A'})</p>
        <p><strong>Enviado em:</strong> ${new Date(report.createdAt).toLocaleString('pt-BR')}</p>
    `;

    if (report.missionDate && typeof report.missionDate.toDate === 'function') {
      printableContent += `<p><strong>Data da Missão:</strong> ${report.missionDate.toDate().toLocaleDateString('pt-BR')}</p>`;
    }
    if (report.startTime && report.endTime) {
      printableContent += `<p><strong>Horário:</strong> ${report.startTime} - ${report.endTime}</p>`;
    }

    if (report.vehicleUsed) {
      printableContent += `
        <h2 style="color: #444; font-size: 18px; margin-top: 20px; margin-bottom: 10px;">Detalhes do Veículo</h2>
        <p><strong>Tipo:</strong> ${report.vehicleType || 'N/A'}</p>
        <p><strong>Placa:</strong> ${report.vehiclePlate || 'N/A'}</p>
        <p><strong>Quilometragem:</strong> ${report.initialMileage !== undefined ? report.initialMileage : 'N/A'} km - ${report.finalMileage !== undefined ? report.finalMileage : 'N/A'} km</p>
      `;
    }

    if (report.notes) {
      printableContent += `
        <h2 style="color: #444; font-size: 18px; margin-top: 20px; margin-bottom: 10px;">Observações</h2>
        <p style="white-space: pre-wrap;">${report.notes}</p>
      `;
    }

    printableContent += `
      <h2 style="color: #444; font-size: 18px; margin-top: 20px; margin-bottom: 10px;">Itens Utilizados</h2>
      <ul>
    `;
    if (report.usedItems && report.usedItems.length > 0) {
      report.usedItems.forEach(item => {
        printableContent += `<li>${item.productName} (${item.sku || 'N/A'}) - <strong>${item.quantity} ${item.unit || 'unidades'}</strong></li>`;
      });
    } else {
      printableContent += `<li>Nenhum item utilizado registrado.</li>`;
    }
    printableContent += `</ul>`;

    printableContent += `
      <h2 style="color: #444; font-size: 18px; margin-top: 20px; margin-bottom: 10px;">Itens Não Utilizados</h2>
      <ul>
    `;
    if (report.unusedItems && report.unusedItems.length > 0) {
      report.unusedItems.forEach(item => {
        printableContent += `<li>${item.productName} (${item.sku || 'N/A'}) - <strong>${item.quantity} ${item.unit || 'unidades'}</strong></li>`;
      });
    } else {
      printableContent += `<li>Nenhum item não utilizado registrado.</li>`;
    }
    printableContent += `</ul>`;

    printableContent += `
      <h2 style="color: #444; font-size: 18px; margin-top: 20px; margin-bottom: 10px;">Status do Relatório</h2>
      <p><strong>Status:</strong> ${report.status.toUpperCase()}</p>
    `;
    if (report.updatedAt) {
      printableContent += `<p><strong>Última atualização:</strong> ${new Date(report.updatedAt).toLocaleString('pt-BR')}</p>`;
    }
    if (report.status === 'approved' && report.approvedBy) {
      printableContent += `<p><strong>Aprovado por (UID):</strong> ${report.approvedBy}</p>`;
    }
    if (report.status === 'rejected' && report.rejectedBy) {
      printableContent += `<p><strong>Rejeitado por (UID):</strong> ${report.rejectedBy}</p>`;
    }
    if (report.status === 'rejected' && report.rejectionReason) {
      printableContent += `<p><strong>Motivo da Rejeição:</strong> ${report.rejectionReason}</p>`;
    }

    printableContent += `</div>`;

    // Open a new window and write the content for printing
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <html>
        <head>
          <title>Relatório de Missão - ${report.missionName}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; color: #333; }
            h1, h2 { color: #1a202c; }
            hr { border: 0; border-top: 1px solid #eee; margin: 20px 0; }
            ul { list-style: inside; padding-left: 0; }
            li { margin-bottom: 5px; }
            strong { font-weight: bold; }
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
      // Optionally close the window after printing, but often left open for user review
      // printWindow.onafterprint = () => printWindow.close();
      addNotification('A janela de impressão foi aberta. Você pode salvar como PDF.', 'success');
    } else {
      addNotification('Não foi possível abrir a janela de impressão. Por favor, desative o bloqueador de pop-ups.', 'error');
    }
  };

  // Determines the Tailwind CSS classes for status badges based on report status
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
    // ProtectedRoute ensures only authorized users can access this page
    <ProtectedRoute allowedRoles={['admin', 'tecnico', 'granadmin']}>
      <div className="min-h-screen bg-gray-100 dark:bg-gray-950 p-4 sm:p-6 md:p-8">
        <div className="max-w-5xl mx-auto">
          {/* Page Header */}
          <div className="flex items-center justify-between mb-6 flex-col sm:flex-row text-center sm:text-left">
            <h1 className="text-2xl md:text-3xl text-gray-800 dark:text-white font-bold mb-4 sm:mb-0">
              <Link href="/dashboard" className="text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 mr-3 transition-colors duration-150" title="Voltar ao Dashboard">
                <MdArrowBack size={28} />
              </Link>
              Meus Relatórios de Missão
            </h1>
            <Link href="/lv/mission-reports/create" passHref legacyBehavior>
              <a className={`${buttonBaseClass} text-white bg-blue-600 hover:bg-blue-700 focus:ring-blue-500`}>
                <MdAddCircleOutline className="mr-2" size={20} /> Novo Relatório
              </a>
            </Link>
          </div>

          {/* Conditional Rendering: Loading, Error, No Reports, or Reports List */}
          {loading ? (
            <LoadingScreen type='data' message="Carregando" /> // Show loading spinner
          ) : error ? (
            // Display error message
            <div className="bg-red-100 border border-red-400 text-red-700 dark:bg-red-900 dark:text-red-300 px-4 py-3 rounded relative mb-4 text-center">
              {error}
            </div>
          ) : reports.length === 0 ? (
            // Message when no reports are found
            <p className="text-gray-600 dark:text-gray-400 text-center py-8">
              Você ainda não enviou nenhum relatório de missão.
            </p>
          ) : (
            // Display list of mission reports
            <div className="space-y-6">
              {reports.map((report) => (
                <div key={report.id} className="bg-white dark:bg-gray-900 p-6 rounded-lg shadow-lg border-l-4 border-blue-500">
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

                  {/* Action Buttons (Edit and Print) */}
                  <div className="mt-4 flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-2 justify-end">
                    {/* Conditionally shows the edit button: within 1 hour AND status 'pending' */}
                    {report.id && (Date.now() - report.createdAt <= ONE_HOUR_IN_MS) && (report.status === 'pending') && (
                      <Link href={`/lv/sendings/${report.id}/edit`} passHref legacyBehavior>
                        <a className={`${buttonBaseClass} text-white bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500`}>
                          <MdEdit className="mr-2" /> Editar
                        </a>
                      </Link>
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
        </div>
      </div>
    </ProtectedRoute>
  );
}
