import express from 'express'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { openTickets } from './database.js'

const clean = value => typeof value === 'string' ? value.trim() : ''
const origins = [
  process.env.RENDER_EXTERNAL_URL,
  process.env.FRONTEND_URL,
  ...(!process.env.RENDER && process.env.NODE_ENV !== 'production'
    ? ['http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:3000'] : [])
].filter(Boolean)

export function createDesk({ file = 'tickets.db', allowed = origins } = {}) {
  const tickets = openTickets(file)
  const app = express()
  const server = createServer(app)
  const io = new Server(server, {
    cors: { origin: allowed },
    // CORS alone does not protect the WebSocket upgrade.
    allowRequest: (request, done) => done(null, allowed.includes(request.headers.origin)),
    transports: ['websocket'],
    maxHttpBufferSize: 16384,
    pingInterval: 5000,
    pingTimeout: 5000
  })
  app.disable('x-powered-by')
  app.get('/health', (req, res) => res.json({ status: 'ok' }))
  app.use(express.static('dist'))

  const agents = new Map()
  const locks = new Map()

  function release(id) {
    locks.delete(id)
    io.emit('ticket_unlocked', { id })
  }

  io.on('connection', socket => {
    // Always acknowledge requests, including malformed or rejected edits.
    function handle(event, action) {
      socket.on(event, (body, ack) => {
        if (typeof ack !== 'function') return
        if (event !== 'join_dashboard' && !agents.has(socket.id)) {
          return ack({ error: 'Join the board first.' })
        }
        try {
          ack(action(body || {}))
        } catch (error) {
          console.error(event, error.message)
          ack({ error: 'Could not complete the request. Please retry.' })
        }
      })
    }

    handle('join_dashboard', ({ name }) => {
      if (agents.has(socket.id)) return { error: 'Already joined.' }
      const used = new Set(agents.values())
      let number = 1
      while (used.has('Agent ' + number)) number++
      let agent = clean(name).slice(0, 25)
      if (!agent || used.has(agent)) agent = 'Agent ' + number
      agents.set(socket.id, agent)
      io.emit('online', agents.size)
      return { agent, tickets: tickets.list(), locks: Object.fromEntries(locks), online: agents.size }
    })

    handle('create_ticket', data => {
      const subject = clean(data.subject)
      const shipment = clean(data.shipment).toUpperCase()
      const details = clean(data.details)
      const priority = data.priority
      if (!subject || subject.length > 100 || !/^[A-Z0-9-]{1,24}$/.test(shipment) ||
          !['Low', 'Medium', 'High'].includes(priority) || details.length > 1000) {
        return { error: 'Check the subject, shipment number, priority and description.' }
      }
      const ticket = tickets.create({ subject, shipment, priority, details })
      io.emit('ticket_created', ticket)
      return { id: ticket.id }
    })

    handle('lock_ticket', ({ id, revision }) => {
      if (!Number.isSafeInteger(id)) return { error: 'Invalid ticket.' }
      const ticket = tickets.get(id)
      if (!ticket || ticket.revision !== revision) return { error: 'Ticket changed. Open the latest version.' }
      // No await between checking ownership and setting the lock.
      if (locks.has(id)) return { error: 'Locked by ' + locks.get(id).name }
      const owner = { socketId: socket.id, name: agents.get(socket.id) }
      locks.set(id, owner)
      io.emit('ticket_locked', { id, owner })
      return { ticket }
    })

    handle('unlock_ticket', ({ id, changes }) => {
      if (locks.get(id)?.socketId !== socket.id) return { error: 'You do not own this lock.' }
      if (changes !== undefined) {
        const { revision, status } = changes || {}
        const notes = clean(changes?.notes)
        if (typeof changes?.notes !== 'string' || typeof revision !== 'string' ||
            !['Open', 'In progress', 'Resolved'].includes(status) || notes.length > 2000 ||
            (status === 'Resolved' && !notes)) {
          return { error: 'Check your status and add a note for a resolved ticket.' }
        }
        const ticket = tickets.save(id, revision, notes, status, agents.get(socket.id))
        if (!ticket) return { error: 'Version changed. Close and reopen the ticket.' }
        io.emit('ticket_updated', ticket)
      }
      release(id)
      return { ok: true }
    })

    socket.on('disconnect', () => {
      for (const [id, owner] of locks) {
        if (owner.socketId === socket.id) release(id)
      }
      if (agents.delete(socket.id)) io.emit('online', agents.size)
    })
  })

  return { server, close: () => io.close(() => tickets.close()) }
}

if (import.meta.main) {
  const port = Number(process.env.PORT || 3000)
  createDesk({ file: process.env.DB_FILE }).server.listen(port, '0.0.0.0',
    () => console.log('Live Ops listening on port ' + port))
}
