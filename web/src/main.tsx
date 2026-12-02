// Entry point. Written as React; Vite's Preact preset maps react and react-dom to preact/compat.
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/wght.css';
import '@blocknote/mantine/style.css';
import './index.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
