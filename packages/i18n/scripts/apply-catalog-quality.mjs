#!/usr/bin/env node
/**
 * One-shot quality fixes for pt-BR and es catalogs (factory/i18n).
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'messages');

/** @type {Record<string, { 'pt-BR': string; es: string }>} */
const FIXES = {
  'nav.tasks': {'pt-BR': 'Tarefas', es: 'Tareas'},
  'nav.overview': {'pt-BR': 'Visão geral', es: 'Resumen'},
  'nav.projects': {'pt-BR': 'Projetos', es: 'Proyectos'},
  'nav.materials': {'pt-BR': 'Materiais', es: 'Materiales'},
  'nav.suppliers': {'pt-BR': 'Fornecedores', es: 'Proveedores'},
  'nav.workforce': {'pt-BR': 'Mão de obra', es: 'Mano de obra'},
  'nav.documents': {'pt-BR': 'Documentos', es: 'Documentos'},
  'nav.settings': {'pt-BR': 'Configurações', es: 'Configuración'},
  'aria.account': {'pt-BR': 'Configurações da conta', es: 'Configuración de la cuenta'},
  'login.feature.visibility': {
    'pt-BR': 'Visibilidade dos projetos',
    es: 'Visibilidad de los proyectos',
  },
  'offline.newTimesheet': {'pt-BR': 'Novo apontamento', es: 'Nueva hoja de horas'},
  'offline.newJha': {'pt-BR': 'Nova APR', es: 'Nueva ATS'},
  'manifest.shortcut.time': {'pt-BR': 'Registrar horas', es: 'Registrar horas'},
  'manifest.shortcut.jha': {'pt-BR': 'APR diária', es: 'ATS diaria'},
  'overview.today': {'pt-BR': 'Hoje na obra', es: 'Hoy en obra'},
  'overview.executive': {'pt-BR': 'Visão geral executiva', es: 'Resumen ejecutivo'},
  'overview.managerDesc': {
    'pt-BR':
      'Acompanhe o desempenho do portfólio, custos de mão de obra e itens que precisam de atenção.',
    es: 'Supervisa el desempeño del portafolio, costos de mano de obra e ítems que requieren atención.',
  },
  'overview.overdueTasks': {'pt-BR': 'Tarefas atrasadas', es: 'Tareas atrasadas'},
  'overview.overdueDetail': {
    'pt-BR': 'Tarefas abertas após o prazo',
    es: 'Tareas abiertas con plazo vencido',
  },
  'overview.approvalQueue': {'pt-BR': 'Fila de aprovação', es: 'Cola de aprobación'},
  'overview.approvalDetail': {
    'pt-BR': 'Registros enviados aguardando decisão',
    es: 'Registros enviados en espera de decisión',
  },
  'overview.safetyToday': {
    'pt-BR': 'Assinaturas de segurança hoje',
    es: 'Firmas de seguridad hoy',
  },
  'overview.overdueLink': {'pt-BR': '{n} tarefas atrasadas', es: '{n} tareas atrasadas'},
  'overview.tsAwaiting': {
    'pt-BR': '{n} apontamentos aguardando revisão',
    es: '{n} hojas de horas en espera de revisión',
  },
  'overview.tsHelp': {
    'pt-BR': 'Verifique quantidades e taxas antes de aprovar.',
    es: 'Verifica cantidades y tarifas antes de aprobar.',
  },
  'overview.ordersHelp': {
    'pt-BR': 'Confirme requisitos, fornecedores e quantidades.',
    es: 'Confirma requisitos, proveedores y cantidades.',
  },
  'overview.assignedProjects': {'pt-BR': 'Projetos atribuídos', es: 'Proyectos asignados'},
  'overview.activeProjects': {'pt-BR': 'Projetos ativos', es: 'Proyectos activos'},
  'overview.myLabour': {'pt-BR': 'Minha mão de obra aprovada', es: 'Mi mano de obra aprobada'},
  'overview.approvedLabour': {
    'pt-BR': 'Mão de obra aprovada · semana',
    es: 'Mano de obra aprobada · semana',
  },
  'overview.hoursWeek': {'pt-BR': 'Horas nesta semana', es: 'Horas esta semana'},
  'overview.activeWorkers': {'pt-BR': 'Trabalhadores ativos', es: 'Trabajadores activos'},
  'overview.workersDetail': {
    'pt-BR': 'Perfis de trabalhadores ativos',
    es: 'Perfiles de trabajadores activos',
  },
  'overview.myTasks': {'pt-BR': 'Minhas tarefas abertas', es: 'Mis tareas abiertas'},
  'overview.awaiting': {'pt-BR': 'Aguardando aprovação', es: 'En espera de aprobación'},
  'overview.awaitingDetail': {
    'pt-BR': '{ts} apontamentos · {po} ordens de compra · {co} OAs',
    es: '{ts} hojas de horas · {po} órdenes de compra · {co} OC',
  },
  'overview.approvedCos': {
    'pt-BR': 'Ordens de alteração aprovadas',
    es: 'Órdenes de cambio aprobadas',
  },
  'overview.cosAwaiting': {
    'pt-BR': '{n} aguardando aprovação',
    es: '{n} en espera de aprobación',
  },
  'overview.budgetActual': {
    'pt-BR': 'Orçado {budget} · Realizado {actual}',
    es: 'Presupuesto {budget} · Real {actual}',
  },
  'overview.earnings': {
    'pt-BR': 'Ganhos aprovados nesta semana',
    es: 'Ingresos aprobados esta semana',
  },
  'overview.labourSpend': {
    'pt-BR': 'Gasto com mão de obra aprovada',
    es: 'Gasto en mano de obra aprobada',
  },
  'overview.noLabour': {
    'pt-BR': 'Nenhuma mão de obra aprovada nesta semana',
    es: 'Sin mano de obra aprobada esta semana',
  },
  'overview.noLabourHelp': {
    'pt-BR': 'Apontamentos aprovados aparecerão neste gráfico.',
    es: 'Las hojas de horas aprobadas aparecerán en este gráfico.',
  },
  'overview.completion': {'pt-BR': 'Conclusão do projeto', es: 'Avance del proyecto'},
  'overview.worksitesSub': {
    'pt-BR': 'Projetos atribuídos ao seu perfil',
    es: 'Proyectos asignados a tu perfil',
  },
  'overview.myTasksCard': {'pt-BR': 'Minhas tarefas', es: 'Mis tareas'},
  'overview.overdueOpen': {
    'pt-BR': '{overdue} atrasadas · {open} abertas',
    es: '{overdue} atrasadas · {open} abiertas',
  },
  'overview.allTasks': {'pt-BR': 'Todas as tarefas', es: 'Todas las tareas'},
  'overview.siteSafety': {'pt-BR': 'Segurança na obra', es: 'Seguridad en obra'},
  'overview.safetySub': {
    'pt-BR': 'Atividade registrada hoje',
    es: 'Actividad registrada hoy',
  },
  'overview.viewJhas': {'pt-BR': 'Ver APRs diárias', es: 'Ver ATS diarias'},
  'overview.dailySafety': {
    'pt-BR': 'Registro diário de segurança',
    es: 'Registro diario de seguridad',
  },
  'overview.logTime': {
    'pt-BR': 'Registrar horas / empreitada',
    es: 'Registrar horas / a destajo',
  },
  'overview.dailyLog': {'pt-BR': 'Diário de obra', es: 'Bitácora de obra'},
  'finance.title': {'pt-BR': 'Visão geral financeira', es: 'Resumen financiero'},
  'finance.desc': {
    'pt-BR':
      'Mão de obra aprovada, consumo de materiais e compromissos de compra em CAD.',
    es: 'Mano de obra aprobada, consumo de materiales y compromisos de compra en CAD.',
  },
  'finance.export': {
    'pt-BR': 'Exportar mão de obra aprovada',
    es: 'Exportar mano de obra aprobada',
  },
  'finance.grossLabour': {
    'pt-BR': 'Mão de obra bruta aprovada',
    es: 'Mano de obra bruta aprobada',
  },
  'finance.materials': {'pt-BR': 'Material consumido', es: 'Material consumido'},
  'finance.approvedOrdered': {'pt-BR': 'Aprovado e pedido', es: 'Aprobado y pedido'},
  'finance.labourPlusMat': {
    'pt-BR': 'Mão de obra + consumo de materiais',
    es: 'Mano de obra + consumo de materiales',
  },
  'finance.labourCard': {
    'pt-BR': 'Custo e remuneração da mão de obra',
    es: 'Costo y remuneración de mano de obra',
  },
  'finance.labourSub': {
    'pt-BR':
      'Somente lançamentos aprovados. Não é um cálculo oficial de folha de pagamento.',
    es: 'Solo entradas aprobadas. No es un cálculo legal de nómina.',
  },
  'finance.hoursUnits': {'pt-BR': 'Horas / unidades', es: 'Horas / unidades'},
  'finance.breakdown': {
    'pt-BR': 'Distribuição de custos por projeto',
    es: 'Desglose de costos por proyecto',
  },
  'finance.breakdownSub': {
    'pt-BR':
      'Mão de obra bruta aprovada e consumo real de materiais. Compromissos são acompanhados separadamente.',
    es: 'Mano de obra bruta aprobada y consumo real de materiales. Los compromisos se siguen por separado.',
  },
  'finance.approvedLabour': {'pt-BR': 'Mão de obra aprovada', es: 'Mano de obra aprobada'},
  'finance.matsConsumed': {'pt-BR': 'Materiais consumidos', es: 'Materiales consumidos'},
  'finance.matUsage': {'pt-BR': 'Uso de materiais', es: 'Uso de materiales'},
  'finance.material': {'pt-BR': 'Material', es: 'Material'},
  'finance.project': {'pt-BR': 'Projeto', es: 'Proyecto'},
  'finance.worker': {'pt-BR': 'Trabalhador', es: 'Trabajador'},
  'settings.title': {
    'pt-BR': 'Configurações e segurança',
    es: 'Configuración y seguridad',
  },
  'settings.desc': {
    'pt-BR':
      'Gerencie preferências regionais, configurações da conta e acesso ao espaço de trabalho.',
    es: 'Administra preferencias regionales, configuración de la cuenta y acceso al espacio de trabajo.',
  },
  'settings.saved': {
    'pt-BR': 'Configurações do espaço salvas.',
    es: 'Configuración del espacio guardada.',
  },
  'settings.save': {'pt-BR': 'Salvar configurações', es: 'Guardar configuración'},
  'editor.noLabour': {
    'pt-BR':
      'Nenhum apontamento enviado ou aprovado para este projeto e dia.',
    es: 'No hay hojas de horas enviadas o aprobadas para este proyecto y día.',
  },
  'editor.noAttachment': {'pt-BR': 'Sem anexo.', es: 'Sin adjunto.'},
  'field.timesheets.projectId': {'pt-BR': 'Projeto', es: 'Proyecto'},
  'field.timesheets.workerId': {'pt-BR': 'Trabalhador', es: 'Trabajador'},
  'field.timesheets.costCodeId': {'pt-BR': 'Centro de custo', es: 'Código de costo'},
  'field.timesheets.hours': {'pt-BR': 'Horas trabalhadas', es: 'Horas trabajadas'},
  'field.timesheets.rateId': {
    'pt-BR': 'Ofício / código de taxa',
    es: 'Oficio / código de tarifa',
  },
  'field.tasks.workerId': {'pt-BR': 'Trabalhador atribuído', es: 'Trabajador asignado'},
  'field.work-orders.workerId': {
    'pt-BR': 'Trabalhador atribuído',
    es: 'Trabajador asignado',
  },
  'resource.incidents.description': {
    'pt-BR': 'Registrar observações de segurança, incidentes e ações de acompanhamento.',
    es: 'Registrar observaciones de seguridad, incidentes y acciones de seguimiento.',
  },
  'resource.materials.singular': {'pt-BR': 'material', es: 'material'},
  'approvals.jhas': {'pt-BR': 'APRs', es: 'ATS'},
  'approvals.description': {
    'pt-BR':
      'Apontamentos, ordens de compra, APRs, diários de obra e ordens de alteração aguardando sua decisão.',
    es: 'Hojas de horas, órdenes de compra, ATS, bitácoras de obra y órdenes de cambio en espera de tu decisión.',
  },
  'site.newJha': {'pt-BR': 'Nova APR diária', es: 'Nueva ATS diaria'},
  'site.logTime': {'pt-BR': 'Registrar horas', es: 'Registrar horas'},
  'site.dailyLog': {'pt-BR': 'Diário de obra', es: 'Bitácora de obra'},
};

let updated = 0;
for (const locale of ['pt-BR', 'es']) {
  const path = join(root, `${locale}.json`);
  const dict = JSON.parse(readFileSync(path, 'utf8'));
  for (const [key, values] of Object.entries(FIXES)) {
    const next = values[locale];
    if (dict[key] !== next) {
      dict[key] = next;
      updated++;
    }
  }
  const sorted = Object.fromEntries(Object.keys(dict).sort().map((k) => [k, dict[k]]));
  writeFileSync(path, `${JSON.stringify(sorted, null, 2)}\n`, 'utf8');
}
console.log(`[catalog-quality] applied ${updated} value updates across pt-BR and es`);