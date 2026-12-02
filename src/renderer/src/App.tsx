import Overlay from './components/Overlay'
import Settings from './components/Settings'

function App(): React.JSX.Element {
  return window.location.hash === '#settings' ? <Settings /> : <Overlay />
}

export default App
