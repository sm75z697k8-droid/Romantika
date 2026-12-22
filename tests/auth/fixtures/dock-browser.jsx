import {slideBack} from '../../../src/app/slide-back'
import {GlassButton,GlassGroup} from '../../../src/components/GlassButton'
import {createRoot} from 'react-dom/client'
import {BottomNavigation} from '../../../src/components/BottomNavigation/BottomNavigation'
import {readSection} from '../../../src/app/routes'
import '../../../src/styles/tokens.css'
import '../../../src/styles/base.css'
import '../../../src/app/shell.css'
const root=createRoot(document.getElementById('root'))
function show(){root.render(<div className="app-shell"><main style={{minHeight:'230vh',background:'linear-gradient(115deg,#650000,#c9a6b2 45%,#d8c7e8 65%,#5b2a86)'}}><GlassButton aria-label="Back" style={{width:44,height:44}} onClick={()=>slideBack(()=>{document.body.dataset.pressed='yes'})}>←</GlassButton><GlassGroup className="test-pair"><button disabled>First</button><button>Second</button></GlassGroup><div style={{height:'49vh',background:'var(--bg)'}}/></main><div className="bottom-page-scrim" aria-hidden="true"/><BottomNavigation active={readSection()} locale={location.search.startsWith('?ms')?'ms':'en'}/></div>)}
addEventListener('hashchange',show);show()
