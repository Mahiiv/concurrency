import React, { useState } from 'react'

export function NewTicket({ create, close, disabled }) {
  function submit(e) {
    e.preventDefault()
    create(Object.fromEntries(new FormData(e.target)))
  }
  return <form onSubmit={submit}>
    <h2>New ticket</h2>
    <label>Subject<input name="subject" required maxLength={100}/></label>
    <div className="pair">
      <label>Shipment ID<input name="shipment" required maxLength={24} placeholder="RD-1234"
        pattern="[a-zA-Z0-9\-]+" title="Letters, numbers and hyphens only"/></label>
      <label>Priority<select name="priority" defaultValue="Medium">
        <option>Low</option><option>Medium</option><option>High</option>
      </select></label>
    </div>
    <label>Description<textarea name="details" maxLength={1000}/></label>
    <div className="actions">
      <button disabled={disabled}>Create ticket</button>
      <button type="button" className="secondary" onClick={close}>Cancel</button>
    </div>
  </form>
}

export function Editor({ ticket, disabled, stale, save, close, busy }) {
  const [status, setStatus] = useState(ticket.status)
  const [notes, setNotes] = useState(ticket.notes)
  return <form onSubmit={e => {e.preventDefault(); save({ revision: ticket.revision, notes, status })}}>
    <h2>#{ticket.id} · {ticket.subject}</h2>
    <p>{ticket.shipment} · {ticket.priority} priority</p>
    <p>{ticket.details}</p>
    {ticket.updatedBy && <small>Last saved by {ticket.updatedBy}</small>}
    {stale && <p role="alert">Your lock ended. Copy any unsaved notes, then close and reopen to review the latest version.</p>}
    <label>Resolution notes<textarea value={notes} maxLength={2000}
      readOnly={disabled} onChange={e => setNotes(e.target.value)} required={status === 'Resolved'}/></label>
    <div className="actions">
      <select aria-label="Status" value={status} disabled={disabled} onChange={e => setStatus(e.target.value)}>
        <option>Open</option><option>In progress</option><option>Resolved</option>
      </select>
      <button disabled={disabled}>Save</button>
      <button className="secondary" type="button" disabled={busy} onClick={close}>Close</button>
    </div>
  </form>
}
