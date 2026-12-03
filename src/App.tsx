import { useConfigStore } from './store/configStore'
import { BlueprintImporter } from './ui/BlueprintImporter'
import { BottomSheet } from './ui/BottomSheet'
import { CatalogScreen } from './ui/CatalogScreen'
import { DebugPanel } from './ui/DebugPanel'
import { SidePanel } from './ui/Panel'
import { PrintSheet } from './ui/PrintSheet'
import { SceneArea } from './ui/SceneArea'
import { TechAlbum } from './ui/TechAlbum'
import { ConsultModal } from './ui/site/ConsultModal'
import { ContactsPage } from './ui/site/ContactsPage'
import { HomePage } from './ui/site/HomePage'
import { PortfolioPage } from './ui/site/PortfolioPage'
import { ServicesPage } from './ui/site/ServicesPage'
import { SiteLayout } from './ui/site/SiteLayout'
import { StudioPage } from './ui/site/StudioPage'
import { useIsMobile } from './ui/useIsMobile'

function SitePageView({ page }: { page: 'home' | 'portfolio' | 'services' | 'studio' | 'contacts' }) {
  switch (page) {
    case 'portfolio':
      return <PortfolioPage />
    case 'services':
      return <ServicesPage />
    case 'studio':
      return <StudioPage />
    case 'contacts':
      return <ContactsPage />
    case 'home':
    default:
      return <HomePage />
  }
}

export function App() {
  const page = useConfigStore((s) => s.page)
  const techAlbumOpen = useConfigStore((s) => s.techAlbumOpen)
  const mobile = useIsMobile()

  if (page === 'configurator') {
    return (
      <>
        {mobile ? (
          // Телефон: сцена сверху, панель в выдвижном листе снизу.
          <div className="no-print flex h-dvh w-full flex-col overflow-hidden">
            <main className="min-h-0 flex-1">
              <SceneArea mobile />
            </main>
            <BottomSheet />
          </div>
        ) : (
          // Десктоп: сцена занимает основную часть, панель шагов справа.
          <div className="no-print flex h-dvh w-full">
            <main className="min-w-0 flex-1">
              <SceneArea mobile={false} />
            </main>
            <SidePanel />
          </div>
        )}
        {techAlbumOpen ? <TechAlbum /> : <PrintSheet />}
        <ConsultModal />
      </>
    )
  }

  if (page === 'import') {
    return (
      <>
        <BlueprintImporter />
        <ConsultModal />
        <div className="pointer-events-none fixed bottom-3 right-3 z-30">
          <DebugPanel />
        </div>
      </>
    )
  }

  if (page === 'catalog') {
    return (
      <>
        <CatalogScreen />
        <ConsultModal />
        <div className="pointer-events-none fixed bottom-3 right-3 z-30">
          <DebugPanel />
        </div>
      </>
    )
  }

  return (
    <>
      <SiteLayout>
        <SitePageView page={page} />
      </SiteLayout>
      <ConsultModal />
      <div className="pointer-events-none fixed bottom-3 right-3 z-30">
        <DebugPanel />
      </div>
    </>
  )
}
