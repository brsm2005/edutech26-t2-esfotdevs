import { Fragment, useMemo, useState } from 'react'
import type { MemoryNote } from '@domain/entities/MemoryNote'
import GlowCard from '@presentation/components/GlowCard'

interface NoteDocumentViewProps {
  note: MemoryNote
  backLabel?: string
  onBackToGraph: () => void
  onSelectConcept: (concept: string) => void
}

type ContentBlock =
  | { kind: 'heading'; level: 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'blockquote'; text: string }
  | { kind: 'divider' }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'code'; code: string; language?: string }

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

function prettyPrintCode(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.includes('\n')) return trimmed

  // Formatea bloques de código en una sola línea (ej. clases/funciones JS/TS/Java/C#)
  let indent = 0
  let out = ''
  let inQuote: "'" | '"' | '`' | null = null

  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i]!
    const prev = trimmed[i - 1] ?? ''

    if (inQuote) {
      out += ch
      if (ch === inQuote && prev !== '\\') inQuote = null
      continue
    }

    if (ch === "'" || ch === '"' || ch === '`') {
      inQuote = ch
      out += ch
      continue
    }

    if (ch === '{') {
      out = out.trimEnd() + ' {\n'
      indent += 1
      out += '  '.repeat(indent)
      continue
    }

    if (ch === '}') {
      indent = Math.max(0, indent - 1)
      out = out.trimEnd() + '\n' + '  '.repeat(indent) + '}'
      const next = trimmed[i + 1]
      if (next && next !== ';' && next !== ',' && next !== ')') {
        out += '\n' + '  '.repeat(indent)
      }
      continue
    }

    if (ch === ';') {
      out += ';'
      const rest = trimmed.slice(i + 1).trimStart()
      if (rest && !rest.startsWith('}')) {
        out += '\n' + '  '.repeat(indent)
      }
      continue
    }

    if (ch === ' ' && (out.endsWith('\n') || out.endsWith('  '))) continue
    out += ch
  }

  return out.replace(/\n{3,}/g, '\n\n').trim()
}

function looksLikeCodeFragment(segment: string): boolean {
  const s = segment.trim()
  if (!s) return false
  if (/\b(class|function|const|let|var|interface|type|return|import|export|async|def|public|private|SELECT|CREATE TABLE)\b/.test(s)) {
    if (/[{}();=<>]/.test(s)) return true
  }
  if (/^[a-zA-Z_$][\w$.]*\([^)]*\)\s*;?$/.test(s)) return true
  return false
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  return trimmed.split('|').map((cell) => cell.trim())
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.includes('|')) return false
  const cells = splitTableRow(trimmed)
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell))
}

/**
 * Extrae fragmentos de código sin backticks mezclados con prosa,
 * además de tablas GFM, encabezados, citas y listas.
 */
function parseProseAndInlineCode(text: string): ContentBlock[] {
  const blocks: ContentBlock[] = []
  const lines = text.split('\n')

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!.trim()
    if (!line) continue

    // Tabla Markdown: fila de encabezados + fila separadora |---|---| + filas de datos
    const nextLine = lines[i + 1]?.trim() ?? ''
    if (line.includes('|') && isTableSeparatorLine(nextLine)) {
      const headers = splitTableRow(line)
      const rows: string[][] = []
      i += 2
      while (i < lines.length) {
        const rowLine = lines[i]!.trim()
        if (!rowLine || !rowLine.includes('|')) {
          i -= 1
          break
        }
        rows.push(splitTableRow(rowLine))
        i += 1
      }
      blocks.push({ kind: 'table', headers, rows })
      continue
    }

    if (/^[-*_]{3,}$/.test(line)) {
      blocks.push({ kind: 'divider' })
      continue
    }

    if (line.startsWith('> ')) {
      blocks.push({ kind: 'blockquote', text: line.replace(/^>\s+/, '') })
      continue
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/)
    if (headingMatch) {
      blocks.push({
        kind: 'heading',
        level: headingMatch[1]!.length <= 2 ? 2 : 3,
        text: headingMatch[2]!.trim(),
      })
      continue
    }

    if (/^[-*•]\s+/.test(line)) {
      const itemText = line.replace(/^[-*•]\s+/, '')
      const last = blocks[blocks.length - 1]
      if (last?.kind === 'list') last.items.push(itemText)
      else blocks.push({ kind: 'list', items: [itemText] })
      continue
    }

    // Divide por separadores claros donde suele alternar código y prosa:
    // "}. ", "); ", o etiquetas tipo "Uso:", "Para extender:", "Ejemplo:"
    const parts = line
      .split(/(?<=\}\.)\s+|(?<=;\))\s+|(?=\b(?:Uso|Ejemplo|Para extender|Salida|Resultado)\s*:)/g)
      .flatMap((part) => {
        const labelMatch = part.match(/^((?:Uso|Ejemplo|Para extender|Salida|Resultado)\s*:)\s*(.+)$/)
        if (labelMatch) return [labelMatch[1]!, labelMatch[2]!]
        // Si empieza con código y termina con una oración explicativa tras "." o ";"
        const trailingProse = part.match(/^(.+[;}]\.?)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+\s+.+)$/)
        if (trailingProse && looksLikeCodeFragment(trailingProse[1]!) && !looksLikeCodeFragment(trailingProse[2]!)) {
          return [trailingProse[1]!, trailingProse[2]!]
        }
        return [part]
      })
      .map((part) => part.trim())
      .filter(Boolean)

    for (const part of parts) {
      const cleanedCode = part.replace(/\.$/, '')
      if (looksLikeCodeFragment(cleanedCode)) {
        const last = blocks[blocks.length - 1]
        if (last?.kind === 'code') {
          last.code = `${last.code}\n\n${prettyPrintCode(cleanedCode)}`
        } else {
          blocks.push({ kind: 'code', code: prettyPrintCode(cleanedCode) })
        }
      } else {
        blocks.push({ kind: 'paragraph', text: part })
      }
    }
  }

  return blocks
}

function parseNoteContent(content: string): ContentBlock[] {
  const blocks: ContentBlock[] = []
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g
  let lastIndex = 0

  for (const match of content.matchAll(fenceRegex)) {
    const matchIndex = match.index ?? 0
    if (matchIndex > lastIndex) {
      blocks.push(...parseProseAndInlineCode(content.slice(lastIndex, matchIndex)))
    }
    const language = match[1]?.trim() || undefined
    const code = (match[2] ?? '').trim()
    if (code) {
      blocks.push({ kind: 'code', code: prettyPrintCode(code), language })
    }
    lastIndex = matchIndex + match[0].length
  }

  if (lastIndex < content.length) {
    blocks.push(...parseProseAndInlineCode(content.slice(lastIndex)))
  }

  return blocks
}

function renderInlineMarkdown(text: string) {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return tokens.map((token, index) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return <strong key={index}>{token.slice(2, -2)}</strong>
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return <code key={index} className="note-inline-code">{token.slice(1, -1)}</code>
    }
    return <Fragment key={index}>{token}</Fragment>
  })
}

const CODE_TOKEN_REGEX =
  /(\/\/[^\n]*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\b(?:class|function|const|let|var|new|return|if|else|for|while|switch|case|break|import|export|from|default|extends|implements|interface|type|async|await|try|catch|throw|this|super|true|false|null|undefined|def|self|None|True|False|public|private|protected|void|SELECT|FROM|WHERE|JOIN|GROUP BY|ORDER BY)\b|\b\d+(?:\.\d+)?\b|\b[A-Z][A-Za-z0-9_]*\b)/g

function highlightCode(code: string) {
  const tokens = code.split(CODE_TOKEN_REGEX)
  return tokens.map((token, index) => {
    if (!token) return null
    if (token.startsWith('//')) {
      return <span key={index} className="tok-comment">{token}</span>
    }
    if (token.startsWith("'") || token.startsWith('"') || token.startsWith('`')) {
      return <span key={index} className="tok-string">{token}</span>
    }
    if (/^\d+(?:\.\d+)?$/.test(token)) {
      return <span key={index} className="tok-number">{token}</span>
    }
    if (
      /^(?:class|function|const|let|var|new|return|if|else|for|while|switch|case|break|import|export|from|default|extends|implements|interface|type|async|await|try|catch|throw|this|super|true|false|null|undefined|def|self|None|True|False|public|private|protected|void|SELECT|FROM|WHERE|JOIN|GROUP BY|ORDER BY)$/.test(
        token,
      )
    ) {
      return <span key={index} className="tok-keyword">{token}</span>
    }
    if (/^[A-Z][A-Za-z0-9_]*$/.test(token)) {
      return <span key={index} className="tok-type">{token}</span>
    }
    return <Fragment key={index}>{token}</Fragment>
  })
}

function NoteCodeBlock({ code, language }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="note-code-block">
      <div className="note-code-header">
        <span className="note-code-lang">{language || 'código'}</span>
        <button type="button" className="note-code-copy" onClick={() => void handleCopy()}>
          {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <pre className="note-code-pre">
        <code>{highlightCode(code)}</code>
      </pre>
    </div>
  )
}

export default function NoteDocumentView({
  note,
  backLabel = '← Volver al grafo',
  onBackToGraph,
  onSelectConcept,
}: NoteDocumentViewProps) {
  const blocks = useMemo(() => parseNoteContent(note.content), [note.content])

  return (
    <GlowCard className="note-doc-card" bodyClassName="note-doc-body">
      <div className="note-doc-topbar">
        <button type="button" className="text-link note-doc-back" onClick={onBackToGraph}>
          {backLabel}
        </button>
        <code className="note-doc-path">{note.rutaVault}</code>
      </div>

      <article className="note-doc-article">
        <div className="memory-note-meta">
          <span className="memory-note-subject">{note.materia}</span>
          <span className={`memory-tag memory-tag-type-${note.tipo}`}>{note.tipo}</span>
          <span className="memory-tag memory-tag-source">{note.fuente}</span>
          <span className="memory-note-date">{formatDate(note.creadoEn)}</span>
        </div>

        <h2 className="note-doc-title">{note.title}</h2>

        <div className="note-doc-content-blocks">
          {blocks.map((block, index) => {
            if (block.kind === 'heading') {
              return block.level === 2 ? (
                <h3 key={index} className="note-doc-h2">{renderInlineMarkdown(block.text)}</h3>
              ) : (
                <h4 key={index} className="note-doc-h3">{renderInlineMarkdown(block.text)}</h4>
              )
            }
            if (block.kind === 'divider') {
              return <hr key={index} className="note-doc-divider" />
            }
            if (block.kind === 'blockquote') {
              return (
                <blockquote key={index} className="note-doc-quote">
                  {renderInlineMarkdown(block.text)}
                </blockquote>
              )
            }
            if (block.kind === 'table') {
              return (
                <div key={index} className="note-table-wrap">
                  <table className="note-table">
                    <thead>
                      <tr>
                        {block.headers.map((header, hIdx) => (
                          <th key={hIdx}>{renderInlineMarkdown(header)}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          {block.headers.map((_, cIdx) => (
                            <td key={cIdx}>{renderInlineMarkdown(row[cIdx] ?? '')}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            }
            if (block.kind === 'code') {
              return <NoteCodeBlock key={index} code={block.code} language={block.language} />
            }
            if (block.kind === 'list') {
              return (
                <ul key={index} className="note-doc-list">
                  {block.items.map((item, itemIdx) => (
                    <li key={itemIdx}>{renderInlineMarkdown(item)}</li>
                  ))}
                </ul>
              )
            }
            return (
              <p key={index} className="note-doc-content">
                {renderInlineMarkdown(block.text)}
              </p>
            )
          })}
        </div>

        {note.conceptos.length > 0 && (
          <div className="note-doc-section">
            <h3>Conceptos relacionados</h3>
            <div className="memory-detail-concepts">
              {note.conceptos.map((concept) => (
                <button
                  key={concept}
                  type="button"
                  className="memory-concept-btn"
                  onClick={() => onSelectConcept(concept)}
                >
                  [[{concept}]]
                </button>
              ))}
            </div>
          </div>
        )}
      </article>
    </GlowCard>
  )
}
