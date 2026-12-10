import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import './styles/tokens.css';
import './styles/global.css';

registerSW({ immediate: true });

const root = document.getElementById('root');
if (!root) throw new Error('root element not found');

createRoot(root).render(<App />);
