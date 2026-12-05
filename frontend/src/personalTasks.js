/* Personal checklist calls. Tasks belong to the signed-in student; the server enforces that. */
import { api } from './services/api.js'

const BASE = '/api/student/personal-tasks'
const path = id => `${BASE}/${encodeURIComponent(id)}`

export const fetchPersonalTasks = token =>
  api(BASE, token).then(data => data.tasks || [])

export const savePersonalTask = (token, id, fields) =>
  api(path(id), token, { method: 'PUT', body: JSON.stringify(fields) }).then(data => data.task)

export const removePersonalTask = (token, id) =>
  api(path(id), token, { method: 'DELETE' })

export const importPersonalTasks = (token, tasks) =>
  api(`${BASE}/import`, token, { method: 'POST', body: JSON.stringify({ tasks }) }).then(data => data.tasks || [])
