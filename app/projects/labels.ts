export function roleLabel(role: string): string {
  return role === 'administrator' ? 'Administrador' : role === 'evaluator' ? 'Avaliador' : role
}

export function projectStatusLabel(status: string): string {
  switch (status) {
    case 'active':
      return 'Ativo'
    case 'completed':
      return 'Concluído'
    case 'archived':
      return 'Arquivado'
    default:
      return status
  }
}

export function memberStatusLabel(status: string): string {
  switch (status) {
    case 'active':
      return 'Ativo'
    case 'pending_onboarding':
      return 'Onboarding pendente'
    case 'inactive':
      return 'Inativo'
    default:
      return status
  }
}
