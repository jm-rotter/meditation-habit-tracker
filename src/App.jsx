import { useState } from 'react'
import Meditate from './Meditate.jsx'
import Habits from './Habits.jsx'
import './index.css'

export default function App() {
  const [tab, setTab] = useState('meditate')
  return (
    <div className="app">
      <main>{tab === 'meditate' ? <Meditate /> : <Habits />}</main>
      <nav>
        <button className={tab === 'meditate' ? 'active' : ''} onClick={() => setTab('meditate')}>Meditate</button>
        <button className={tab === 'habits' ? 'active' : ''} onClick={() => setTab('habits')}>Habits</button>
      </nav>
    </div>
  )
}
