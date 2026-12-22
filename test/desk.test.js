import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { io } from 'socket.io-client'
import { createDesk } from '../server.js'

const origin = 'https://helpdesk.example'
async function setup(t) {
  const desk = createDesk({ file: ':memory:', allowed: [origin] })
  desk.server.listen(0, '127.0.0.1')
  await once(desk.server, 'listening')
  const sockets = []
  t.after(() => {
    for (const client of sockets) client.disconnect()
    desk.close()
  })
  return async (site = origin) => {
    const socket = io('http://127.0.0.1:' + desk.server.address().port, {
      extraHeaders: { Origin: site }, transports: ['websocket'], reconnection: false
    })
    sockets.push(socket)
    if (site !== origin) return once(socket, 'connect_error')
    await once(socket, 'connect')
    const send = (event, body) => socket.timeout(3000).emitWithAck(event, body)
    const board = await send('join_dashboard', {})
    return { socket, send, board }
  }
}

test('50 simultaneous editors have exactly one winner and only that socket can save', async t => {
  const connect = await setup(t)
  const clients = await Promise.all(Array.from({ length: 50 }, () => connect()))
  const { id, revision } = clients[0].board.tickets[0]
  const replies = await Promise.all(clients.map(c => c.send('lock_ticket', { id, revision })))
  assert.equal(replies.filter(r => r.ticket).length, 1)
  assert.equal(replies.filter(r => r.error?.startsWith('Locked by')).length, 49)
  const winner = clients[replies.findIndex(r => r.ticket)]
  const other = clients.find(c => c !== winner)
  const changes = { notes: 'Tow truck dispatched', status: 'In progress', revision }
  assert.ok((await other.send('unlock_ticket', { id, changes })).error)
  assert.ok((await other.send('unlock_ticket', { id })).error)
  assert.ok((await winner.send('unlock_ticket', { id, changes: { ...changes, revision: 'old' } })).error)
  const late = await connect()
  assert.equal(late.board.locks[id].socketId, winner.socket.id)
  const update = once(other.socket, 'ticket_updated')
  const release = once(other.socket, 'ticket_unlocked')
  assert.ok((await winner.send('unlock_ticket', { id, changes })).ok)
  assert.equal((await update)[0].notes, changes.notes)
  assert.equal((await release)[0].id, id)
  assert.ok((await other.send('lock_ticket', { id, revision })).error)
})

test('abrupt transport loss releases all and only the departed socket’s tickets', async t => {
  const connect = await setup(t)
  const a = await connect(), b = await connect()
  const [first, second, third] = a.board.tickets
  await a.send('lock_ticket', first)
  await a.send('lock_ticket', second)
  await b.send('lock_ticket', third)
  const released = []
  const both = new Promise(resolve => b.socket.on('ticket_unlocked', ({ id }) => {
    released.push(id)
    if (released.length === 2) resolve()
  }))
  a.socket.io.engine.close()
  await both
  assert.deepEqual(released, [first.id, second.id])
  const late = await connect()
  assert.deepEqual(Object.keys(late.board.locks), [String(third.id)])
  assert.ok((await b.send('lock_ticket', first)).ticket)
  assert.ok((await b.send('unlock_ticket', { id: first.id })).ok)
})

test('creation is validated and broadcast, and foreign browser origins are refused', async t => {
  const connect = await setup(t)
  const a = await connect(), b = await connect()
  assert.ok((await a.send('create_ticket', {})).error)
  const received = once(b.socket, 'ticket_created')
  const result = await a.send('create_ticket', { subject: 'Late truck', shipment: 'RD-1', priority: 'High' })
  assert.equal((await received)[0].id, result.id)
  assert.ok((await connect('https://wrong.example'))[0])
})
