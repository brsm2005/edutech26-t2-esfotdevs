import { useEffect, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { AssistantChatUseCase } from '@application/use-cases/AssistantChatUseCase'
import type { BuildKnowledgeGraphUseCase } from '@application/use-cases/BuildKnowledgeGraphUseCase'
import type { BuildMemoryHierarchyUseCase } from '@application/use-cases/BuildMemoryHierarchyUseCase'
import type { GetPaymentGatewayStatusUseCase } from '@application/use-cases/GetPaymentGatewayStatusUseCase'
import type { ResolvePaymentReturnUseCase } from '@application/use-cases/ResolvePaymentReturnUseCase'
import type { StartPlanCheckoutUseCase } from '@application/use-cases/StartPlanCheckoutUseCase'
import type { GetPlanStatusUseCase } from '@application/use-cases/GetPlanStatusUseCase'
import type { GetStudentMemoryUseCase } from '@application/use-cases/GetStudentMemoryUseCase'
import type { SaveMemoryNoteUseCase } from '@application/use-cases/SaveMemoryNoteUseCase'
import type { StudentSessionUseCase } from '@application/use-cases/StudentSessionUseCase'
import type { SynthesizeSpeechUseCase } from '@application/use-cases/SynthesizeSpeechUseCase'
import type { TranscribeSpeechUseCase } from '@application/use-cases/TranscribeSpeechUseCase'
import type { ConnectClient } from '@domain/entities/ConnectClient'
import type { IntegrationGuide } from '@domain/entities/IntegrationGuide'
import type { ProjectInfo } from '@domain/entities/ProjectInfo'
import AccountMenu from '@presentation/components/AccountMenu'
import AudienceLoop from '@presentation/components/AudienceLoop'
import ConnectSection from '@presentation/components/ConnectSection'
import CopyField from '@presentation/components/CopyField'
import CursorGrid from '@presentation/components/CursorGrid'
import DotGrid from '@presentation/components/DotGrid'
import GlowCard from '@presentation/components/GlowCard'
import IntegrationSection from '@presentation/components/IntegrationSection'
import MyMemoriesSection from '@presentation/components/MyMemoriesSection'
import BrainModel from '@presentation/components/BrainModel'
import PillTabs from '@presentation/components/PillTabs'
import PricingSection from '@presentation/components/PricingSection'
import ThemeToggle from '@presentation/components/ThemeToggle'
import InstallAppButton from '@presentation/components/InstallAppButton'
import { themeColor } from '@presentation/theme/themeColor'
import type { Theme } from '@domain/entities/Theme'

interface HomePageProps {
  theme: Theme
  onToggleTheme: () => void
  project: ProjectInfo
  guides: readonly IntegrationGuide[]
  clients: readonly ConnectClient[]
  getStudentMemoryUseCase: GetStudentMemoryUseCase
  saveMemoryNoteUseCase: SaveMemoryNoteUseCase
  studentSessionUseCase: StudentSessionUseCase
  buildKnowledgeGraphUseCase: BuildKnowledgeGraphUseCase
  buildMemoryHierarchyUseCase: BuildMemoryHierarchyUseCase
  startPlanCheckoutUseCase: StartPlanCheckoutUseCase
  getPaymentGatewayStatusUseCase: GetPaymentGatewayStatusUseCase
  resolvePaymentReturnUseCase: ResolvePaymentReturnUseCase
  getPlanStatusUseCase: GetPlanStatusUseCase
  assistantChatUseCase: AssistantChatUseCase
  synthesizeSpeechUseCase: SynthesizeSpeechUseCase
  transcribeSpeechUseCase: TranscribeSpeechUseCase
}

const navTabs = [
  { id: 'inicio', label: 'Inicio' },
  { id: 'informacion', label: 'Información' },
  { id: 'integraciones', label: 'Guía de integración' },
  { id: 'precios', label: 'Precios' },
] as const

const mobileActionTabs = [
  { id: 'mis-memorias', label: 'Mis Memorias' },
  { id: 'conectar', label: 'Conectar mi IA' },
] as const

const tabs = [
  ...navTabs,
  { id: 'mis-memorias', label: 'Mis Memorias' },
  { id: 'conectar', label: 'Conectar' },
] as const

type TabId = (typeof tabs)[number]['id']

function tabFromHash(hasPendingPaymentReturn: boolean): TabId {
  if (hasPendingPaymentReturn) return 'precios'
  const hash = window.location.hash.slice(1)
  return tabs.find((tab) => tab.id === hash)?.id ?? 'inicio'
}

export default function HomePage({
  theme,
  onToggleTheme,
  project,
  guides,
  clients,
  getStudentMemoryUseCase,
  saveMemoryNoteUseCase,
  studentSessionUseCase,
  buildKnowledgeGraphUseCase,
  buildMemoryHierarchyUseCase,
  startPlanCheckoutUseCase,
  getPaymentGatewayStatusUseCase,
  resolvePaymentReturnUseCase,
  getPlanStatusUseCase,
  assistantChatUseCase,
  synthesizeSpeechUseCase,
  transcribeSpeechUseCase,
}: HomePageProps) {
  const [activeTab, setActiveTab] = useState<TabId>(() => tabFromHash(resolvePaymentReturnUseCase.hasPendingReturn()))

  useEffect(() => {
    const syncTab = () => {
      if (tabs.some((tab) => `#${tab.id}` === window.location.hash) || !window.location.hash) {
        setActiveTab(tabFromHash(resolvePaymentReturnUseCase.hasPendingReturn()))
      }
    }
    window.addEventListener('popstate', syncTab)
    window.addEventListener('hashchange', syncTab)
    return () => {
      window.removeEventListener('popstate', syncTab)
      window.removeEventListener('hashchange', syncTab)
    }
  }, [resolvePaymentReturnUseCase])

  function selectTab(id: TabId) {
    if (window.location.hash !== `#${id}`) {
      window.history.pushState(null, '', `#${id}`)
    }
    setActiveTab(id)
    window.scrollTo({ top: 0 })
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number
    switch (event.key) {
      case 'ArrowRight': nextIndex = (index + 1) % navTabs.length; break
      case 'ArrowLeft': nextIndex = (index - 1 + navTabs.length) % navTabs.length; break
      case 'Home': nextIndex = 0; break
      case 'End': nextIndex = navTabs.length - 1; break
      default: return
    }
    event.preventDefault()
    selectTab(navTabs[nextIndex].id)
    document.getElementById(`tab-${navTabs[nextIndex].id}`)?.focus()
  }

  return (
    <>
      <div className="page-background" aria-hidden="true">
        <DotGrid baseColor={themeColor('#3a3446', theme)} activeColor={themeColor('#ffffff', theme)} dotSize={5} gap={18} proximity={140} shockRadius={320} shockStrength={5} />
      </div>
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <header className="site-header">
        <div className="shell header-inner">
          <a className="brand" href="#inicio" aria-label="OpenMind, inicio" onClick={(event) => { event.preventDefault(); selectTab('inicio') }}>
            <span className="brand-mark" aria-hidden="true"><span /></span>
            <span>Open<span className="brand-light">Mind</span><span className="brand-dot">.</span></span>
          </a>
          <div className="header-actions">
            <PillTabs
              tabs={navTabs}
              mobileActions={mobileActionTabs}
              activeTab={activeTab}
              onSelect={selectTab}
              onKeyDown={handleTabKeyDown}
            />
            <InstallAppButton />
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <button type="button" className="button button-secondary header-cta" onClick={() => selectTab('mis-memorias')}>Mis Memorias</button>
            <button type="button" className="button button-primary header-cta" onClick={() => selectTab('conectar')}>Conectar mi IA</button>
            <AccountMenu studentSessionUseCase={studentSessionUseCase} onGoToLogin={() => selectTab('mis-memorias')} />
          </div>
        </div>
      </header>

      <main id="contenido">
        <div role="tabpanel" id="panel-inicio" aria-labelledby="tab-inicio" tabIndex={0} hidden={activeTab !== 'inicio'}>
        <section className="hero" id="inicio">
          <div className="shell hero-inner">
            <div className="hero-copy">
              <AudienceLoop />
              <h1>Tu conocimiento <em>te acompaña.</em></h1>
            <GlowCard className="hero-card">
              <p className="hero-description">{project.description}</p>
              <CopyField value={project.mcpUrl} label="Tu URL de OpenMind" compact />
              <div className="hero-actions">
                <button type="button" className="button button-primary" onClick={() => selectTab('conectar')}>Conectar mi IA <span aria-hidden="true">→</span></button>
                <button type="button" className="text-link" onClick={() => selectTab('informacion')}>Cómo funciona <span aria-hidden="true">→</span></button>
              </div>
              <p className="hero-principle">{project.principle}</p>
            </GlowCard>
            </div>
            <div className="hero-orbit" aria-hidden="true">
              <BrainModel />
            </div>
          </div>
        </section>
        </div>

        <div role="tabpanel" id="panel-informacion" aria-labelledby="tab-informacion" tabIndex={0} hidden={activeTab !== 'informacion'}>
        <section className="section info-section" id="informacion">
          <div className="shell info-shell">
            <div className="info-block" id="como-funciona">
              <div className="info-heading">
                <h2>Una memoria, <span>muchas formas de aprender.</span></h2>
                <p>La memoria es tuya porque tus apuntes no quedan encerrados en el historial de una sola IA: puedes guardarlos, consultarlos y relacionarlos desde herramientas compatibles.</p>
              </div>
              <div className="info-tools-grid">
                <CursorGrid />
                {project.tools.map((tool, index) => (
                  <GlowCard key={tool.name} className="info-card">
                    <article className="info-tool-card">
                      <div className="info-tool-top">
                        <span className="tool-number">0{index + 1}</span>
                        <span className="tool-arrow" aria-hidden="true">↗</span>
                      </div>
                      <code>{tool.name}</code>
                      <p>{tool.description}</p>
                    </article>
                  </GlowCard>
                ))}
              </div>
            </div>

            <div className="info-block info-limitations" id="limitaciones">
              <div className="info-subheading">
                <h2>Lo que debes <span>tener en cuenta.</span></h2>
                <p>OpenMind también necesita límites claros.</p>
              </div>
              <div className="info-limitations-grid">
                {project.limitations.map((item) => (
                  <GlowCard key={item.title} className="info-card">
                    <article className="info-limitation-card">
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                    </article>
                  </GlowCard>
                ))}
              </div>
            </div>
          </div>
        </section>
        </div>

        <div role="tabpanel" id="panel-mis-memorias" aria-label="Mis Memorias" tabIndex={0} hidden={activeTab !== 'mis-memorias'}>
        <MyMemoriesSection
          isActive={activeTab === 'mis-memorias'}
          getStudentMemoryUseCase={getStudentMemoryUseCase}
          saveMemoryNoteUseCase={saveMemoryNoteUseCase}
          studentSessionUseCase={studentSessionUseCase}
          buildKnowledgeGraphUseCase={buildKnowledgeGraphUseCase}
          buildMemoryHierarchyUseCase={buildMemoryHierarchyUseCase}
          assistantChatUseCase={assistantChatUseCase}
          synthesizeSpeechUseCase={synthesizeSpeechUseCase}
          transcribeSpeechUseCase={transcribeSpeechUseCase}
        />
        </div>

        <div role="tabpanel" id="panel-conectar" aria-label="Conectar" tabIndex={0} hidden={activeTab !== 'conectar'}>
        <ConnectSection mcpUrl={project.mcpUrl} clients={clients} />
        </div>

        <div role="tabpanel" id="panel-integraciones" aria-labelledby="tab-integraciones" tabIndex={0} hidden={activeTab !== 'integraciones'}>
        <IntegrationSection guides={guides} providers={project.providers} />
        </div>
        <div role="tabpanel" id="panel-precios" aria-labelledby="tab-precios" tabIndex={0} hidden={activeTab !== 'precios'}>
        <PricingSection
          startPlanCheckoutUseCase={startPlanCheckoutUseCase}
          getPaymentGatewayStatusUseCase={getPaymentGatewayStatusUseCase}
          resolvePaymentReturnUseCase={resolvePaymentReturnUseCase}
          getPlanStatusUseCase={getPlanStatusUseCase}
          studentSessionUseCase={studentSessionUseCase}
          onGoToMemories={() => selectTab('mis-memorias')}
        />
        </div>
      </main>
      {activeTab !== 'mis-memorias' && (
      <footer className="footer">
        <div className="shell footer-grid">
          <div className="footer-brand">
            <a className="brand" href="#inicio" onClick={(event) => { event.preventDefault(); selectTab('inicio') }}>
              <span className="brand-mark" aria-hidden="true"><span /></span>
              <span>Open<span className="brand-light">Mind</span><span className="brand-dot">.</span></span>
            </a>
            <p>{project.principle}</p>
          </div>
          <nav className="footer-col" aria-label="Secciones">
            <h2>Explorar</h2>
            <ul>
              {tabs.map((tab) => (
                <li key={tab.id}>
                  <a href={`#${tab.id}`} onClick={(event) => { event.preventDefault(); selectTab(tab.id) }}>{tab.label}</a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="footer-col">
            <h2>Proyecto</h2>
            <ul>
              <li><a href={project.repoUrl} target="_blank" rel="noreferrer">Código en GitHub <span aria-hidden="true">↗</span></a></li>
              <li>Hackathon EduTech Eight Academy by n8n</li>
              <li>Equipo ESFOTDEVS · EPN</li>
            </ul>
          </div>
          <div className="footer-col footer-connect">
            <h2>Conectar</h2>
            <CopyField value={project.mcpUrl} label="URL del servidor MCP" compact />
          </div>
        </div>
        <div className="shell footer-bottom">
          <p>© 2026 OpenMind · Solo datos sintéticos en esta demo.</p>
          <a href="#inicio" onClick={(event) => { event.preventDefault(); selectTab('inicio') }}>Volver al inicio <span aria-hidden="true">↑</span></a>
        </div>
      </footer>
      )}
    </>
  )
}
