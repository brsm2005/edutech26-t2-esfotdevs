import { useState } from 'react'
import { AssistantChatUseCase } from '@application/use-cases/AssistantChatUseCase'
import { BuildKnowledgeGraphUseCase } from '@application/use-cases/BuildKnowledgeGraphUseCase'
import { BuildMemoryHierarchyUseCase } from '@application/use-cases/BuildMemoryHierarchyUseCase'
import { GetPaymentGatewayStatusUseCase } from '@application/use-cases/GetPaymentGatewayStatusUseCase'
import { ResolvePaymentReturnUseCase } from '@application/use-cases/ResolvePaymentReturnUseCase'
import { StartPlanCheckoutUseCase } from '@application/use-cases/StartPlanCheckoutUseCase'
import { GetConnectClientsUseCase } from '@application/use-cases/GetConnectClientsUseCase'
import { GetIntegrationGuidesUseCase } from '@application/use-cases/GetIntegrationGuidesUseCase'
import { GetProjectInfoUseCase } from '@application/use-cases/GetProjectInfoUseCase'
import { GetPlanStatusUseCase } from '@application/use-cases/GetPlanStatusUseCase'
import { GetStudentMemoryUseCase } from '@application/use-cases/GetStudentMemoryUseCase'
import { SaveMemoryNoteUseCase } from '@application/use-cases/SaveMemoryNoteUseCase'
import { StudentSessionUseCase } from '@application/use-cases/StudentSessionUseCase'
import { SynthesizeSpeechUseCase } from '@application/use-cases/SynthesizeSpeechUseCase'
import { TranscribeSpeechUseCase } from '@application/use-cases/TranscribeSpeechUseCase'
import { ThemePreferenceUseCase } from '@application/use-cases/ThemePreferenceUseCase'
import type { Theme } from '@domain/entities/Theme'
import { ApiSpeechToTextGateway } from '@infrastructure/repositories/ApiSpeechToTextGateway'
import { ApiTextToSpeechGateway } from '@infrastructure/repositories/ApiTextToSpeechGateway'
import { BrowserThemeRepository } from '@infrastructure/repositories/BrowserThemeRepository'
import { MockMemoryRepository } from '@infrastructure/repositories/MockMemoryRepository'
import { StaticConnectClientRepository } from '@infrastructure/repositories/StaticConnectClientRepository'
import { StaticIntegrationGuideRepository } from '@infrastructure/repositories/StaticIntegrationGuideRepository'
import { StaticProjectRepository } from '@infrastructure/repositories/StaticProjectRepository'
import { StripePaymentGateway } from '@infrastructure/repositories/StripePaymentGateway'
import { SupabaseAssistantRepository } from '@infrastructure/repositories/SupabaseAssistantRepository'
import { SupabaseAuthRepository } from '@infrastructure/repositories/SupabaseAuthRepository'
import { SupabaseMcpMemoryUploadGateway } from '@infrastructure/repositories/SupabaseMcpMemoryUploadGateway'
import { SupabaseMemoryRepository } from '@infrastructure/repositories/SupabaseMemoryRepository'
import { SupabasePlanRepository } from '@infrastructure/repositories/SupabasePlanRepository'
import HomePage from '@presentation/pages/HomePage'
import { ThemeContext } from '@presentation/theme/ThemeContext'
import './App.css'

const getProjectInfoUseCase = new GetProjectInfoUseCase(new StaticProjectRepository())
const getIntegrationGuidesUseCase = new GetIntegrationGuidesUseCase(new StaticIntegrationGuideRepository())
const getConnectClientsUseCase = new GetConnectClientsUseCase(new StaticConnectClientRepository())
// Temporal: cambiar a true para previsualizar el grafo con datos de prueba.
const USE_MOCK_MEMORIES = false
const memoryRepository = USE_MOCK_MEMORIES ? new MockMemoryRepository() : new SupabaseMemoryRepository()
const getStudentMemoryUseCase = new GetStudentMemoryUseCase(memoryRepository)
const saveMemoryNoteUseCase = new SaveMemoryNoteUseCase(new SupabaseMcpMemoryUploadGateway())
const authRepository = new SupabaseAuthRepository()
const studentSessionUseCase = new StudentSessionUseCase(authRepository)
const buildKnowledgeGraphUseCase = new BuildKnowledgeGraphUseCase()
const buildMemoryHierarchyUseCase = new BuildMemoryHierarchyUseCase()
const paymentGateway = new StripePaymentGateway()
const startPlanCheckoutUseCase = new StartPlanCheckoutUseCase(paymentGateway, authRepository)
const getPaymentGatewayStatusUseCase = new GetPaymentGatewayStatusUseCase(paymentGateway)
const resolvePaymentReturnUseCase = new ResolvePaymentReturnUseCase(paymentGateway)
const getPlanStatusUseCase = new GetPlanStatusUseCase(new SupabasePlanRepository())
const assistantChatUseCase = new AssistantChatUseCase(new SupabaseAssistantRepository())
const synthesizeSpeechUseCase = new SynthesizeSpeechUseCase(new ApiTextToSpeechGateway())
const transcribeSpeechUseCase = new TranscribeSpeechUseCase(new ApiSpeechToTextGateway())

const themePreferenceUseCase = new ThemePreferenceUseCase(new BrowserThemeRepository())

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => themePreferenceUseCase.current())

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    themePreferenceUseCase.set(next)
    setTheme(next)
  }

  return (
    <ThemeContext.Provider value={theme}>
    <HomePage
      theme={theme}
      onToggleTheme={toggleTheme}
      project={getProjectInfoUseCase.execute()}
      guides={getIntegrationGuidesUseCase.execute()}
      clients={getConnectClientsUseCase.execute()}
      getStudentMemoryUseCase={getStudentMemoryUseCase}
      saveMemoryNoteUseCase={saveMemoryNoteUseCase}
      studentSessionUseCase={studentSessionUseCase}
      buildKnowledgeGraphUseCase={buildKnowledgeGraphUseCase}
      buildMemoryHierarchyUseCase={buildMemoryHierarchyUseCase}
      startPlanCheckoutUseCase={startPlanCheckoutUseCase}
      getPaymentGatewayStatusUseCase={getPaymentGatewayStatusUseCase}
      resolvePaymentReturnUseCase={resolvePaymentReturnUseCase}
      getPlanStatusUseCase={getPlanStatusUseCase}
      assistantChatUseCase={assistantChatUseCase}
      synthesizeSpeechUseCase={synthesizeSpeechUseCase}
      transcribeSpeechUseCase={transcribeSpeechUseCase}
    />
    </ThemeContext.Provider>
  )
}
