import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'

const examples = [
  [100, 'Incorrect weight on invoice', 'RD-3518', 'Low', 'Billing shows 980 lb. Check the signed weight slip.'],
  [101, 'Missing delivery receipt', 'RD-4620', 'Medium', 'The driver needs to upload the signed receipt from Fort Worth.'],
  [102, 'Change pickup time', 'RD-6845', 'Low', 'The customer requested a 3 pm pickup in Austin.'],
  [103, 'Refrigeration unit alert', 'RD-5790', 'High', 'The driver reported a temperature warning outside Houston.'],
  [104, 'Delivery delayed in Dallas', 'RD-8624', 'Medium', 'The loading dock is occupied. Confirm a new delivery slot.'],
  [105, 'Truck breakdown on I-35', 'RD-7901', 'High', 'Truck 42 has a flat tire near Waco. Arrange roadside assistance and update the customer.']
]

export function openTickets(file) {
  const db = new DatabaseSync(file)
  db.exec(`CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY, subject TEXT, shipment TEXT, priority TEXT,
    details TEXT, notes TEXT DEFAULT '', status TEXT DEFAULT 'Open',
    revision TEXT, updatedBy TEXT DEFAULT ''
  )`)
  if (!db.prepare('SELECT id FROM tickets LIMIT 1').get()) {
    const insert = db.prepare('INSERT INTO tickets(id,subject,shipment,priority,details,revision) VALUES(?,?,?,?,?,?)')
    for (const ticket of examples) insert.run(...ticket, randomUUID())
  }

  const get = id => db.prepare('SELECT * FROM tickets WHERE id = ?').get(id)
  return {
    get,
    list: () => db.prepare('SELECT * FROM tickets ORDER BY id DESC').all(),
    create({ subject, shipment, priority, details }) {
      const result = db.prepare(`INSERT INTO tickets(subject,shipment,priority,details,revision)
        VALUES(?,?,?,?,?)`).run(subject, shipment, priority, details, randomUUID())
      return get(result.lastInsertRowid)
    },
    save(id, revision, notes, status, agent) {
      const result = db.prepare(`UPDATE tickets SET notes=?,status=?,updatedBy=?,revision=?
        WHERE id=? AND revision=?`).run(notes, status, agent, randomUUID(), id, revision)
      return result.changes ? get(id) : null
    },
    close: () => db.close()
  }
}
