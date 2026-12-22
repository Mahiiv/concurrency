import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { io } from 'socket.io-client'
import { Truck, Lock, Plus, UserRound } from 'lucide-react'
import { NewTicket, Editor } from './Forms'
import '@fontsource-variable/inter'
import './style.css'

const backend = import.meta.env.DEV ? 'http://localhost:3000'
  : location.hostname.endsWith('.vercel.app') ? 'https://live-ops-mahiiv.onrender.com'
  : location.origin
const socket = io(backend, { autoConnect: false, transports: ['websocket'] })

function App() {
  const [agent, setAgent] = useState('')
  const [online, setOnline] = useState(0)
  const [connection, setConnection] = useState('Connecting')
  const [tickets, setTickets] = useState([])
  const [locks, setLocks] = useState({})
  const [filter, setFilter] = useState('Active')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState(null)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const ready = connection === 'Connected'

  useEffect(() => {
    function lost() {
      setConnection('Offline')
      setBusy(false)
    }

    function join() {
      const id = socket.id
      socket.timeout(9000).emit('join_dashboard', { name: sessionStorage.agent || new URLSearchParams(location.search).get("agent") }, (err, data) => {
        if (id !== socket.id) return
        if (err || data.error) return reconnect()
        setAgent(data.agent)
        sessionStorage.agent = data.agent
        setTickets(data.tickets)
        setLocks(data.locks)
        setOnline(data.online)
        setConnection('Connected')
      })
    }

    socket.on('connect', join)
    socket.on('disconnect', lost)
    socket.on('connect_error', lost)
    socket.on('online', setOnline)
    socket.on('ticket_created', ticket => setTickets(old => [ticket, ...old]))
    socket.on('ticket_updated', ticket => setTickets(old => old.map(t => t.id === ticket.id ? ticket : t)))
    socket.on('ticket_locked', ({ id, owner }) => setLocks(old => ({ ...old, [id]: owner })))
    socket.on('ticket_unlocked', ({ id }) => setLocks(old => {
      const next = { ...old }
      delete next[id]
      return next
    }))
    // End the socket on navigation, even if the browser caches the page.
    const leave = () => socket.disconnect()
    const resume = () => socket.connect()
    window.addEventListener('pagehide', leave)
    window.addEventListener('pageshow', resume)
    socket.connect()
    return () => {
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('pageshow', resume)
      socket.removeAllListeners()
      socket.disconnect()
    }
  }, [])

  function reconnect() {
    socket.disconnect()
    socket.connect()
  }

  function request(event, data, success) {
    if (!ready || busy || !socket.connected) return
    setBusy(true)
    setMessage('')
    const id = socket.id
    socket.timeout(9000).emit(event, data, (err, reply) => {
      if (socket.id !== id) return
      setBusy(false)
      if (err) {
        setMessage('Request timed out. Check the board before trying again.')
        return reconnect()
      }
      if (reply.error) return setMessage(reply.error)
      success(reply)
    })
  }

  function edit(ticket) {
    request('lock_ticket', { id: ticket.id, revision: ticket.revision }, result => setEditing(result.ticket))
  }

  function create(data) {
    request('create_ticket', data, result => {
      setCreating(false)
      setFilter('Active')
      setSearch('')
      setMessage('Ticket #' + result.id + ' created.')
    })
  }

  function finish(changes) {
    request('unlock_ticket', { id: editing.id, changes }, () => {
      setEditing(null)
      if (changes) setMessage('Ticket #' + editing.id + ' saved.')
    })
  }

  const active = tickets.filter(t => t.status !== 'Resolved')
  const visible = tickets.filter(t => {
    if (filter === 'Active' && t.status === 'Resolved') return false
    if (filter === 'Resolved' && t.status !== 'Resolved') return false
    const text = '#' + t.id + ' ' + t.subject + ' ' + t.shipment
    return text.toLowerCase().includes(search.trim().toLowerCase())
  })
  const stale = editing && ready && locks[editing.id]?.socketId !== socket.id

  return <>
    <header>
      <div className="wrap bar">
        <strong><Truck size={26}/> RapidDispatch</strong>
        <span><UserRound size={17}/> {agent || 'Joining…'}</span>
      </div>
    </header>
    {connection === 'Offline' && <div className="banner" role="alert">Connection Lost: Reconnecting...</div>}
    <main className="wrap">
      <div className="bar">
        <h1>Live Ops Helpdesk</h1>
        <span className="online">{ready ? '● ' + online + ' online' : connection}</span>
      </div>
      {message && <p role="status" className="notice">{message}</p>}
      {creating && <NewTicket disabled={!ready || busy} create={create}
        close={() => { setCreating(false); setMessage('') }}/>}
      {editing && <Editor ticket={editing} disabled={!ready || busy || stale}
        stale={stale} save={finish} close={() => {
          if (stale || !ready) { setEditing(null); setMessage('') }
          else finish()
        }} busy={busy}/>}
      {!editing && !creating && <div className="tools">
        <input type="search" placeholder="Search tickets or shipments" aria-label="Search tickets"
          value={search} onChange={e => setSearch(e.target.value)}/>
        <select aria-label="Ticket filter" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="Active">Active ({active.length})</option>
          <option value="Resolved">Resolved ({tickets.length - active.length})</option>
          <option value="All">All tickets ({tickets.length})</option>
        </select>
        <button disabled={!ready || busy} onClick={() => {setCreating(true); setMessage('')}}>
          <Plus size={17}/> New ticket
        </button>
      </div>}
      <table>
        <thead><tr><th>Ticket</th><th>Subject</th><th>Priority</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          {visible.map(t => {
            const owner = locks[t.id]
            const mine = owner && owner.socketId === socket.id
            const locked = owner && !mine
            const disabled = !ready || busy || locked || !!editing || creating
            return <tr key={t.id} className={locked ? 'locked' : mine ? 'mine' : ''}
              onClick={() => {if (!disabled) edit(t)}}>
              <td>#{t.id}</td>
              <td>{t.subject}<small>{t.shipment}</small></td>
              <td><span className={t.priority}>{t.priority}</span></td>
              <td>{locked ? <strong><Lock size={15}/> Locked by {owner.name}</strong>
                : mine ? 'Editing' : t.status}</td>
              <td><button disabled={disabled} onClick={e => {e.stopPropagation(); edit(t)}}>Edit</button></td>
            </tr>
          })}
        </tbody>
      </table>
      {!visible.length && <p className="empty">{ready ? 'No tickets found.' : 'Waiting for the server…'}</p>}
    </main>
  </>
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>)
