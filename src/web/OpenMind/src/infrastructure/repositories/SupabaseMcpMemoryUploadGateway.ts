import type { CreateMemoryNoteInput } from '@domain/entities/MemoryNote'
import type { MemoryUploadGateway } from '@domain/repositories/MemoryUploadGateway'
import {
  supabase,
  supabaseUrl,
} from '@infrastructure/supabase/supabaseClient'

interface McpToolResult {
  content?: Array<{ type?: string; text?: string }>
  isError?: boolean
}

interface McpJsonRpcResponse {
  result?: McpToolResult
  error?: { message?: string }
}

export class SupabaseMcpMemoryUploadGateway implements MemoryUploadGateway {
  async saveNote(input: CreateMemoryNoteInput): Promise<void> {
    const { data: sessionData } = await supabase.auth.getSession()
    const accessToken = sessionData.session?.access_token
    if (!accessToken) {
      throw new Error('Inicia sesión en OpenMind para guardar contenido.')
    }

    const res = await fetch(`${supabaseUrl}/functions/v1/mcp`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: {
          name: 'guardar_nota',
          arguments: {
            titulo: input.titulo,
            contenido: input.contenido,
            materia: input.materia,
            tipo: input.tipo,
            conceptos: input.conceptos.join(', '),
            fuente: 'otra',
            ...(input.materiaNueva ? { materia_nueva: true } : {}),
          },
        },
      }),
    })

    const payload = (await res.json().catch(() => ({}))) as McpJsonRpcResponse
    if (!res.ok) {
      throw new Error(payload.error?.message || 'No pudimos guardar el contenido en OpenMind.')
    }

    if (payload.error?.message) {
      throw new Error(payload.error.message)
    }

    if (payload.result?.isError) {
      const rawText = payload.result.content?.[0]?.text ?? ''
      let message = rawText || 'OpenMind no pudo guardar la nota.'
      try {
        const parsed = JSON.parse(rawText) as { mensaje?: string; error?: string }
        if (parsed.mensaje || parsed.error) {
          message = parsed.mensaje || parsed.error || message
        }
      } catch {
        // Si no es JSON, usamos el texto plano devuelto por la herramienta.
      }
      throw new Error(message)
    }
  }
}
