import { useState } from 'react'
import { BuildContentTreeUseCase } from '@application/use-cases/BuildContentTreeUseCase'
import { BuildKnowledgeGraphUseCase } from '@application/use-cases/BuildKnowledgeGraphUseCase'
import { GetPaymentGatewayStatusUseCase } from '@application/use-cases/GetPaymentGatewayStatusUseCase'
import { ResolvePaymentReturnUseCase } from '@application/use-cases/ResolvePaymentReturnUseCase'
import { StartPlanCheckoutUseCase } from '@application/use-cases/StartPlanCheckoutUseCase'
import { GetConnectClientsUseCase } from '@application/use-cases/GetConnectClientsUseCase'
import { GetIntegrationGuidesUseCase } from '@application/use-cases/GetIntegrationGuidesUseCase'
import { GetProjectInfoUseCase } from '@application/use-cases/GetProjectInfoUseCase'
import { GetPlanStatusUseCase } from '@application/use-cases/GetPlanStatusUseCase'
import { GetStudentMemoryUseCase } from '@application/use-cases/GetStudentMemoryUseCase'
import { StudentSessionUseCase } from '@application/use-cases/StudentSessionUseCase'
import { ThemePreferenceUseCase } from '@application/use-cases/ThemePreferenceUseCase'
import type { Theme } from '@domain/entities/Theme'
import { BrowserThemeRepository } from '@infrastructure/repositories/BrowserThemeRepository'
import { StaticConnectClientRepository } from '@infrastructure/repositories/StaticConnectClientRepository'
import { StaticIntegrationGuideRepository } from '@infrastructure/repositories/StaticIntegrationGuideRepository'
import { StaticProjectRepository } from '@infrastructure/repositories/StaticProjectRepository'
import { StripePaymentGateway } from '@infrastructure/repositories/StripePaymentGateway'
import { SupabaseAuthRepository } from '@infrastructure/repositories/SupabaseAuthRepository'
import { SupabaseMemoryRepository } from '@infrastructure/repositories/SupabaseMemoryRepository'
import { SupabasePlanRepository } from '@infrastructure/repositories/SupabasePlanRepository'
import HomePage from '@presentation/pages/HomePage'
import { ThemeContext } from '@presentation/theme/ThemeContext'
import './App.css'

const getProjectInfoUseCase = new GetProjectInfoUseCase(new StaticProjectRepository())
const getIntegrationGuidesUseCase = new GetIntegrationGuidesUseCase(new StaticIntegrationGuideRepository())
const getConnectClientsUseCase = new GetConnectClientsUseCase(new StaticConnectClientRepository())
const getStudentMemoryUseCase = new GetStudentMemoryUseCase(new SupabaseMemoryRepository())
const authRepository = new SupabaseAuthRepository()
const studentSessionUseCase = new StudentSessionUseCase(authRepository)
const buildKnowledgeGraphUseCase = new BuildKnowledgeGraphUseCase()
const buildContentTreeUseCase = new BuildContentTreeUseCase()
const paymentGateway = new StripePaymentGateway()
const startPlanCheckoutUseCase = new StartPlanCheckoutUseCase(paymentGateway, authRepository)
const getPaymentGatewayStatusUseCase = new GetPaymentGatewayStatusUseCase(paymentGateway)
const resolvePaymentReturnUseCase = new ResolvePaymentReturnUseCase(paymentGateway)
const getPlanStatusUseCase = new GetPlanStatusUseCase(new SupabasePlanRepository())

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
      studentSessionUseCase={studentSessionUseCase}
      buildKnowledgeGraphUseCase={buildKnowledgeGraphUseCase}
      buildContentTreeUseCase={buildContentTreeUseCase}
      startPlanCheckoutUseCase={startPlanCheckoutUseCase}
      getPaymentGatewayStatusUseCase={getPaymentGatewayStatusUseCase}
      resolvePaymentReturnUseCase={resolvePaymentReturnUseCase}
      getPlanStatusUseCase={getPlanStatusUseCase}
    />
    </ThemeContext.Provider>
  )
}
