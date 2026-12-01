export type NotificationPayload = {
  project_name?: string
  inviter_name?: string
  result?: 'approved' | 'rejected'
  [key: string]: unknown
}

export function notificationText(type: string, payload: NotificationPayload): string {
  switch (type) {
    case 'project_invitation':
      return `Você foi convidado para o projeto “${payload.project_name ?? 'sem nome'}” por ${
        payload.inviter_name ?? 'um administrador'
      }.`
    case 'permission_decision':
      return payload.result === 'approved'
        ? 'Sua solicitação para criar projetos foi aprovada.'
        : 'Sua solicitação para criar projetos foi recusada.'
    default:
      return 'Você tem uma nova notificação.'
  }
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(iso))
}
