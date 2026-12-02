// Entry point. Written as React; Vite's Preact preset maps react and react-dom to preact/compat.
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/wght.css';
import '@blocknote/mantine/style.css';
import './app.css';
import './rich.css';
import { App } from './App.jsx';

createRoot(document.getElementById('root')).render(<App />);
