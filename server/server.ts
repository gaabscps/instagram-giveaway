import express from 'express'
import cors from 'cors'
import path from 'path'
import fs from 'fs'
import extractionsRouter from './routes/extractions.js'
import giveawaysRouter from './routes/giveaways.js'

const app = express()
const PORT = 3001

app.use(cors())
app.use(express.json())

fs.mkdirSync(path.resolve('data/giveaways'), { recursive: true })
fs.mkdirSync(path.resolve('data/avatars'), { recursive: true })

app.use('/avatars', express.static(path.resolve('data/avatars')))
app.use('/api/extractions', extractionsRouter)
app.use('/api/giveaways', giveawaysRouter)

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.listen(PORT, () => {
  console.log(`API server running on http://localhost:${PORT}`)
})
