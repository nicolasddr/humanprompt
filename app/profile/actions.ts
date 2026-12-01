'use server'

import { revalidatePath } from 'next/cache'
import { eq } from 'drizzle-orm'
import { requireUserId } from '@/lib/supabase/server'
import { transaction, profiles } from '@/lib/db'
import { PROFILE_NAME_MAX } from '@/lib/limits'

export type UpdateProfileState = { error: string } | { ok: string } | null

export async function updateProfile(
  _prev: UpdateProfileState,
  formData: FormData,
): Promise<UpdateProfileState> {
  const userId = await requireUserId()

  const name = String(formData.get('name') ?? '').trim()

  if (!name) return { error: 'Informe um nome.' }
  if (name.length > PROFILE_NAME_MAX) {
    return { error: `O nome pode ter no máximo ${PROFILE_NAME_MAX} caracteres.` }
  }

  const updated = await transaction((tx) =>
    tx
      .update(profiles)
      .set({ name })
      .where(eq(profiles.id, userId))
      .returning({ id: profiles.id }),
  )

  if (updated.length === 0) {
    return { error: 'Não foi possível atualizar seu nome. Tente novamente.' }
  }

  revalidatePath('/', 'layout')
  return { ok: 'Nome atualizado.' }
}
