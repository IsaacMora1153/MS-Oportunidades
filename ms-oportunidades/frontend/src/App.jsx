
import { useState } from 'react';
import Kanban from './pages/Kanban/Kanban.jsx';
import Oportunidades from './pages/Oportunidades/Oportunidades.jsx';
import './index.css';
import PanelToken from './auth/PanelToken.jsx';

function App() {
  const [vista, setVista] = useState('tablero');

  return (
    <>
      <PanelToken />
      <nav className="app-tabs">
        <button
          className={vista === 'listado' ? 'activa' : ''}
          onClick={() => setVista('listado')}
        >
          Listado
        </button>
        <button
          className={vista === 'tablero' ? 'activa' : ''}
          onClick={() => setVista('tablero')}
        >
          Tablero
        </button>
      </nav>
      {vista === 'listado' ? <Oportunidades /> : <Kanban />}
    </>
  );
}

export default App;