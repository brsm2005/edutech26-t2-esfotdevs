import type {
  AssistantConversation,
  AssistantMessage,
  AssistantReply,
  AssistantUsedNote,
} from '@domain/entities/AssistantChat'
import type { AssistantRepository, AssistantSendContext } from '@domain/repositories/AssistantRepository'
import {
  supabase,
  supabasePublishableKey,
  supabaseUrl,
} from '@infrastructure/supabase/supabaseClient'

interface ConversationRow {
  id: string
  titulo: string | null
  creado_en: string
  actualizado_en: string
}

interface RawUsedNote {
  id?: unknown
  titulo?: unknown
  materia?: unknown
  tipo?: unknown
  fuente?: unknown
  ruta?: unknown
  fecha?: unknown
}

interface MessageRow {
  id: number | string
  rol: 'estudiante' | 'asistente'
  contenido: string
  notas_usadas: RawUsedNote[] | null
  creado_en: string
}

interface AssistantFunctionResponse {
  conversacion_id?: string
  respuesta?: string
  respuesta_voz?: string
  notas_usadas?: RawUsedNote[]
  error?: string
  sin_horas?: boolean
  fallback?: boolean
}

function normalizeUsedNotes(raw: RawUsedNote[] | null | undefined): AssistantUsedNote[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is RawUsedNote => Boolean(item && typeof item === 'object'))
    .map((item, index) => ({
      id: typeof item.id === 'number' ? item.id : index,
      titulo: typeof item.titulo === 'string' && item.titulo.trim() ? item.titulo.trim() : 'Nota sin título',
      materia: typeof item.materia === 'string' ? item.materia : null,
      tipo: typeof item.tipo === 'string' ? item.tipo : null,
      fuente: typeof item.fuente === 'string' ? item.fuente : null,
      ruta: typeof item.ruta === 'string' ? item.ruta : null,
      fecha: typeof item.fecha === 'string' ? item.fecha : null,
    }))
}

export class SupabaseAssistantRepository implements AssistantRepository {
  async listConversations(): Promise<readonly AssistantConversation[]> {
    const { data, error } = await supabase
      .from('conversaciones')
      .select('id, titulo, creado_en, actualizado_en')
      .order('actualizado_en', { ascending: false })

    if (error) throw new Error(error.message)

    return ((data ?? []) as ConversationRow[]).map((row) => ({
      id: row.id,
      titulo: row.titulo?.trim() || 'Conversación sin título',
      creadoEn: row.creado_en,
      actualizadoEn: row.actualizado_en,
    }))
  }

  async getMessages(conversationId: string): Promise<readonly AssistantMessage[]> {
    const { data, error } = await supabase
      .from('mensajes')
      .select('id, rol, contenido, notas_usadas, creado_en')
      .eq('conversacion_id', conversationId)
      .order('creado_en', { ascending: true })

    if (error) throw new Error(error.message)

    return ((data ?? []) as MessageRow[]).map((row) => ({
      id: String(row.id),
      rol: row.rol,
      contenido: row.contenido,
      notasUsadas: normalizeUsedNotes(row.notas_usadas),
      creadoEn: row.creado_en,
    }))
  }

  async sendMessage(
    message: string,
    conversationId?: string,
    context?: AssistantSendContext,
  ): Promise<AssistantReply> {
    const { data: sessionData } = await supabase.auth.getSession()
    const accessToken = sessionData.session?.access_token
    if (!accessToken) {
      throw new Error('Inicia sesión en OpenMind para conversar con tu asistente.')
    }

    // 1) Intenta primero el motor rápido /api/assistant (Groq sobre tus notas reales).
    const fastAttempt = await fetch('/api/assistant', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        mensaje: message,
        ...(conversationId ? { conversacion_id: conversationId } : {}),
        ...(context?.history?.length ? { historial: context.history.slice(-10) } : {}),
        ...(context?.notes?.length ? { notas: context.notes } : {}),
      }),
    }).catch(() => null)

    if (fastAttempt) {
      const fastPayload = (await fastAttempt.json().catch(() => ({}))) as AssistantFunctionResponse
      if (fastAttempt.ok && fastPayload.conversacion_id && typeof fastPayload.respuesta === 'string') {
        return {
          conversacionId: fastPayload.conversacion_id,
          respuesta: fastPayload.respuesta,
          respuestaVoz:
            typeof fastPayload.respuesta_voz === 'string' && fastPayload.respuesta_voz.trim()
              ? fastPayload.respuesta_voz.trim()
              : fastPayload.respuesta,
          notasUsadas: normalizeUsedNotes(fastPayload.notas_usadas),
        }
      }
      if (!fastPayload.fallback && fastAttempt.status < 500) {
        throw new Error(fastPayload.error || 'El asistente no pudo responder en este momento.')
      }
    }

    // 2) Fallback automático a la Edge Function oficial en Supabase (n8n + Gemini).
    const res = await fetch(`${supabaseUrl}/functions/v1/asistente`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: supabasePublishableKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        mensaje: message,
        ...(conversationId && !conversationId.startsWith('fast-')
          ? { conversacion_id: conversationId }
          : {}),
      }),
    })

    const payload = (await res.json().catch(() => ({}))) as AssistantFunctionResponse
    if (!res.ok) {
      throw new Error(payload.error || 'El asistente no pudo responder en este momento.')
    }

    if (!payload.conversacion_id || typeof payload.respuesta !== 'string') {
      throw new Error('La respuesta del asistente llegó incompleta.')
    }

    return {
      conversacionId: payload.conversacion_id,
      respuesta: payload.respuesta,
      respuestaVoz:
        typeof payload.respuesta_voz === 'string' && payload.respuesta_voz.trim()
          ? payload.respuesta_voz.trim()
          : payload.respuesta,
      notasUsadas: normalizeUsedNotes(payload.notas_usadas),
    }
  }

  async deleteConversation(conversationId: string): Promise<void> {
    const { error } = await supabase
      .from('conversaciones')
      .delete()
      .eq('id', conversationId)

    if (error) throw new Error(error.message)
  }
}
