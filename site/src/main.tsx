import '@fontsource/archivo/400.css';
import '@fontsource/archivo/600.css';
import '@fontsource/archivo/800.css';
import '@fontsource/anton/400.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/big-shoulders-display/800.css';
import '@fontsource/graduate/400.css';
import '@fontsource/roboto-slab/700.css';
import '@fontsource/saira-condensed/700.css';
import '@mozabes/ygg-ui/styles';
import '../../src/ui/layout.css';
import './site.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Site } from './Site';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Site />
  </StrictMode>,
);
