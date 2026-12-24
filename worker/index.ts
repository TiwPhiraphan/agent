import { Hono } from 'hono'
import AuthRoute from './routes/auth'
import MysaveRoute from './routes/mysave'
import ReportsRoute from './routes/reports'
import { type Environment } from './types/bindings'

const app = new Hono<Environment>().basePath('/api')

app.route('/auth', AuthRoute)
app.route('/mysave', MysaveRoute)
app.route('/reports', ReportsRoute)

export default app