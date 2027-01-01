import '@fontsource/archivo/400.css';
import '@fontsource/archivo/600.css';
import '@fontsource/archivo/800.css';
import '@mozabes/ygg-ui/styles';
import '../../src/ui/layout.css';
import '../../src/ui/content.css';
import './site.css';
import { SiteFooter, Link } from '@mozabes/ygg-ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Route, Routes } from 'react-router';
import { Masthead } from '../../src/ui/Masthead';
import { SportsShell } from '../../src/ui/Shell';
import { Home } from './Home';

const queries = new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: 1 } } });

const footer = (
  <SiteFooter className="site-foot" end="Data from ESPN">
    Made by <Link href="https://mikeobrien.io">Mike O’Brien</Link> with <Link href="https://ygg-ui.mikeobrien.io/">ygg-ui</Link>.
  </SiteFooter>
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <SportsShell masthead={<Masthead league="SPORTS" />} footer={footer}>
        <Routes>
          <Route path="/day/:day" element={<Home />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </SportsShell>
    </QueryClientProvider>
  </StrictMode>,
);
